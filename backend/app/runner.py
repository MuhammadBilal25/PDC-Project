"""Execution service: compiles predefined C/C++ programs on demand and runs them
with a timeout, an output cap and a one-job-at-a-time limit."""

from __future__ import annotations

import json
import os
import platform
import shutil
import signal
import subprocess
import threading
import time
from pathlib import Path

from .catalog import PROGRAMS

NATIVE = Path(__file__).resolve().parent.parent / "native"
SRC, BUILD = NATIVE / "src", NATIVE / "build"
EXE = ".exe" if os.name == "nt" else ""
DEFAULT_TIMEOUT = float(os.environ.get("PL_TIMEOUT", "30"))
MAX_OUTPUT = 64 * 1024

_build_lock = threading.Lock()
_run_slot = threading.Semaphore(int(os.environ.get("PL_MAX_JOBS", "1")))


def _first_line(cmd: list[str]) -> str | None:
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
        return (out.stdout or out.stderr).strip().splitlines()[0]
    except Exception:
        return None


_toolchain_cache: dict | None = None


def toolchain(refresh: bool = False) -> dict:
    global _toolchain_cache
    if _toolchain_cache is not None and not refresh:
        return _toolchain_cache
    tools = {name: shutil.which(name) for name in ("gcc", "mpicc", "mpirun", "ompi_info")}
    mpi = None
    if tools["mpirun"] and tools["mpicc"]:
        # Some Open MPI builds (e.g. Ubuntu 26.04) print a help-file error for `mpirun --version`,
        # so ask ompi_info first and keep mpirun as the fallback.
        mpi = (_first_line(["ompi_info", "--version"]) if tools["ompi_info"] else None) or _first_line(["mpirun", "--version"])
        if mpi and set(mpi) <= {"-", " "}:
            mpi = "Open MPI (version unknown)"
    info = {
        "gcc": _first_line(["gcc", "--version"]) if tools["gcc"] else None,
        "mpi": mpi,
    }
    info["openmp"] = bool(info["gcc"])
    info["platform"] = f"{platform.system()} {platform.release()} ({platform.machine()})"
    info["cpu"] = platform.processor() or platform.machine()
    info["cpu_count"] = os.cpu_count()
    _toolchain_cache = info
    return info


def available(kind: str) -> tuple[bool, str]:
    tc = toolchain()
    if kind == "native" and not tc["gcc"]:
        return False, "gcc with OpenMP/Pthreads is not installed on the backend. Run the backend on Linux or WSL (see README)."
    if kind == "mpi" and not tc["mpi"]:
        return False, "Open MPI (mpicc/mpirun) is not installed on the backend. Run the backend on Linux or WSL (see README)."
    return True, ""


class ExecutionError(RuntimeError):
    pass


def ensure_binary(program: str) -> Path:
    spec = PROGRAMS[program]
    src = SRC / spec["source"]
    exe = BUILD / (Path(spec["source"]).stem + EXE)
    with _build_lock:
        newest = max(src.stat().st_mtime, (SRC / "common.h").stat().st_mtime)
        if exe.exists() and exe.stat().st_mtime >= newest:
            return exe
        BUILD.mkdir(parents=True, exist_ok=True)
        if spec["kind"] == "mpi":
            cmd = ["mpicc", "-O2", "-o", str(exe), str(src), "-lm"]
        else:
            cmd = ["gcc", "-O2", "-fopenmp", "-pthread", "-o", str(exe), str(src), "-lm"]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if res.returncode != 0:
            raise ExecutionError("Compilation failed:\n" + res.stderr[-4000:])
    return exe


def _kill_tree(proc: subprocess.Popen) -> None:
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)
        else:
            os.killpg(proc.pid, signal.SIGKILL)
    except Exception:
        proc.kill()


def execute(program: str, variant: str, params: dict) -> dict:
    """Run one program and return a structured result (never raises for run-time failures)."""
    spec = PROGRAMS[program]
    ok, why = available(spec["kind"])
    if not ok:
        return {"status": "unavailable", "error": why}
    try:
        exe = ensure_binary(program)
    except ExecutionError as e:
        return {"status": "error", "error": str(e)}

    args = [a.format(variant=variant, **params) for a in spec["argv"]]
    cmd = [str(exe), *args]
    env = dict(os.environ)
    if spec["kind"] == "mpi":
        np_ = params.get("workers", 2)
        cmd = ["mpirun", "--oversubscribe", "--bind-to", "none", "-np", str(np_), *cmd]
        if hasattr(os, "geteuid") and os.geteuid() == 0:
            cmd.insert(1, "--allow-run-as-root")
        env.update(OMPI_MCA_rmaps_base_oversubscribe="1", OMPI_ALLOW_RUN_AS_ROOT="1",
                   OMPI_ALLOW_RUN_AS_ROOT_CONFIRM="1", OMPI_MCA_btl_vader_single_copy_mechanism="none")
    else:
        env["OMP_NUM_THREADS"] = str(params.get("workers", 1))

    timeout = spec.get("timeout", DEFAULT_TIMEOUT)
    display_cmd = " ".join([c if not c.startswith(str(BUILD)) else "./" + Path(c).name for c in cmd])

    with _run_slot:
        t0 = time.perf_counter()
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env,
                                start_new_session=(os.name != "nt"))
        timed_out = False
        try:
            out, err = proc.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            _kill_tree(proc)
            out, err = proc.communicate()
        wall = (time.perf_counter() - t0) * 1000

    out, err = (out or "")[-MAX_OUTPUT:], (err or "")[-MAX_OUTPUT:]
    result = None
    lines = []
    for line in out.splitlines():
        if line.startswith("@@RESULT "):
            try:
                result = json.loads(line[9:])
            except json.JSONDecodeError:
                pass
        else:
            lines.append(line)

    base = {"command": display_cmd, "stdout": "\n".join(lines), "stderr": err.strip(), "wall_ms": round(wall, 3)}
    if timed_out:
        return {**base, "status": "timeout",
                "error": f"Execution exceeded the {timeout:g} s limit and was terminated."
                         + (" This is the expected outcome of the deadlock demonstration." if variant == "deadlock" else "")}
    if proc.returncode != 0 or result is None:
        return {**base, "status": "error",
                "error": f"Program exited with code {proc.returncode}." + ("" if result else " No result line was produced.")}
    return {**base, "status": "ok", "result": result}
