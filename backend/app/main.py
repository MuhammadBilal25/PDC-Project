"""ParallelLab FastAPI backend.

Endpoints
  GET  /api/health        toolchain and machine information
  GET  /api/programs      whitelisted programs, variants and parameter ranges
  POST /api/run           run one program variant
  POST /api/benchmark     baseline vs parallel over several worker counts -> speedup, efficiency
  GET  /api/history       saved experiments (SQLite)
  DELETE /api/history     clear history
"""

from __future__ import annotations

import statistics
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import db
from .catalog import PROGRAMS, ValidationError, public_catalog, validate
from .runner import available, execute, toolchain

app = FastAPI(title="ParallelLab API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
db.init()


class RunRequest(BaseModel):
    program: str
    variant: str | None = None
    params: dict = Field(default_factory=dict)
    save: bool = True


class BenchmarkRequest(BaseModel):
    program: str
    variant: str | None = None
    params: dict = Field(default_factory=dict)
    workers: list[int] = Field(default_factory=lambda: [1, 2, 4, 8])
    repeats: int = Field(default=3, ge=1, le=5)


def environment(workers=None) -> dict:
    tc = toolchain()
    return {"platform": tc["platform"], "cpu": tc["cpu"], "cpu_count": tc["cpu_count"],
            "compiler": tc["gcc"], "mpi": tc["mpi"], "workers": workers}


@app.get("/api/health")
def health():
    tc = toolchain(refresh=True)
    return {"status": "ok", "toolchain": tc,
            "execution": {k: available(k)[0] for k in ("native", "mpi", "cuda")}}


@app.get("/api/programs")
def programs():
    return public_catalog()


@app.post("/api/run")
def run(req: RunRequest):
    try:
        spec, variant, params = validate(req.program, req.variant, req.params)
    except ValidationError as e:
        raise HTTPException(422, str(e))
    res = execute(req.program, variant, params)
    workers = params.get("workers") or sum(params.get(k, 0) for k in spec.get("workers_from", [])) or None
    res.update(program=req.program, variant=variant, params=params, environment=environment(workers))
    if req.save and res["status"] != "unavailable":
        r = res.get("result") or {}
        res["id"] = db.save("run", req.program, variant, params, res["status"], r.get("time_ms"),
                            r.get("workers", workers), r.get("correct"), r or res.get("error"), res["environment"])
    return res


@app.post("/api/benchmark")
def benchmark(req: BenchmarkRequest):
    spec = PROGRAMS.get(req.program)
    if not spec or "baseline" not in spec:
        raise HTTPException(422, "This program has no sequential baseline for a speedup comparison.")
    worker_list = sorted({w for w in req.workers if isinstance(w, int)})
    if not worker_list or len(worker_list) > 8:
        raise HTTPException(422, "Give between 1 and 8 worker counts.")
    try:
        _, variant, params = validate(req.program, req.variant, req.params)
        for w in worker_list:
            validate(req.program, variant, {**params, "workers": w})
    except ValidationError as e:
        raise HTTPException(422, str(e))
    ok, why = available(spec["kind"])
    if not ok:
        return {"status": "unavailable", "error": why}

    def measure(v, p):
        times, last = [], None
        for _ in range(req.repeats):
            last = execute(req.program, v, p)
            if last["status"] != "ok":
                return None, last
            times.append(last["result"]["time_ms"])
        return statistics.median(times), last

    base = spec["baseline"]
    base_variant = base.get("variant", variant)
    base_params = {**params, "workers": base.get("workers", 1)}
    t_seq, last = measure(base_variant, base_params)
    if t_seq is None:
        return {"status": "error", "error": "Baseline run failed: " + last.get("error", ""), "detail": last}

    rows = []
    for w in worker_list:
        t_par, last = measure(variant, {**params, "workers": w})
        if t_par is None:
            rows.append({"workers": w, "status": last["status"], "error": last.get("error")})
            continue
        speedup = t_seq / t_par if t_par > 0 else None
        rows.append({"workers": w, "status": "ok", "time_ms": round(t_par, 4),
                     "speedup": round(speedup, 4) if speedup else None,
                     "efficiency": round(speedup / w, 4) if speedup else None,
                     "correct": last["result"].get("correct")})
    out = {"status": "ok", "program": req.program, "variant": variant, "baseline_variant": base_variant,
           "params": params, "repeats": req.repeats, "baseline_ms": round(t_seq, 4), "rows": rows,
           "environment": environment(worker_list)}
    best = max((r for r in rows if r.get("speedup")), key=lambda r: r["speedup"], default=None)
    out["id"] = db.save("benchmark", req.program, variant, params, "ok",
                        best["time_ms"] if best else None, best["workers"] if best else None,
                        all(r.get("correct") for r in rows if r["status"] == "ok"),
                        {"baseline_ms": out["baseline_ms"], "rows": rows}, out["environment"])
    return out


@app.get("/api/history")
def get_history(limit: int = 100):
    return db.history(max(1, min(limit, 500)))


@app.delete("/api/history")
def clear_history():
    db.clear()
    return {"status": "ok"}


# Serve the built React app (frontend/dist) when present, so one server hosts everything.
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = DIST / path
        return FileResponse(f if path and f.is_file() else DIST / "index.html")
