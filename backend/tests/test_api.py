"""API tests. Execution tests are skipped automatically when gcc / Open MPI are missing
(run them on Linux or WSL with build-essential and openmpi-bin installed)."""

import os
import tempfile

os.environ.setdefault("PL_DB", os.path.join(tempfile.mkdtemp(), "test.db"))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.runner import available  # noqa: E402

client = TestClient(app)
native = pytest.mark.skipif(not available("native")[0], reason="gcc/OpenMP not installed")
mpi = pytest.mark.skipif(not available("mpi")[0], reason="Open MPI not installed")


def test_health_and_catalog():
    assert client.get("/api/health").json()["status"] == "ok"
    ids = {p["id"] for p in client.get("/api/programs").json()}
    assert {"sort", "race", "omp", "mpi_ring", "mpi_deadlock", "matmul"} <= ids


@pytest.mark.parametrize("body", [
    {"program": "rm -rf /", "params": {}},
    {"program": "sort", "variant": "evil", "params": {}},
    {"program": "sort", "params": {"n": 10**12}},
    {"program": "sort", "params": {"n": "1; reboot"}},
    {"program": "mpi_deadlock", "params": {"workers": 3}},
])
def test_validation_rejects_bad_input(body):
    assert client.post("/api/run", json=body).status_code == 422


@native
def test_sort_runs_and_is_correct():
    r = client.post("/api/run", json={"program": "sort", "variant": "pthreads", "params": {"n": 50000, "workers": 4}}).json()
    assert r["status"] == "ok" and r["result"]["correct"] is True


@native
def test_race_unsafe_vs_mutex():
    safe = client.post("/api/run", json={"program": "race", "variant": "mutex", "params": {"iters": 100000, "workers": 4}}).json()
    assert safe["result"]["lost"] == 0


@native
def test_benchmark_computes_speedup():
    r = client.post("/api/benchmark", json={"program": "matmul", "variant": "openmp", "params": {"n": 150},
                                             "workers": [1, 2], "repeats": 1}).json()
    assert r["status"] == "ok"
    for row in r["rows"]:
        assert row["speedup"] == pytest.approx(r["baseline_ms"] / row["time_ms"], rel=1e-2)
        assert row["efficiency"] == pytest.approx(row["speedup"] / row["workers"], rel=1e-2)


@mpi
def test_mpi_ring():
    r = client.post("/api/run", json={"program": "mpi_ring", "params": {"workers": 4, "laps": 2}}).json()
    assert r["status"] == "ok" and r["result"]["token"] == 12


@mpi
def test_mpi_deadlock_times_out():
    r = client.post("/api/run", json={"program": "mpi_deadlock", "variant": "deadlock", "params": {"workers": 2, "count": 100000}}).json()
    assert r["status"] == "timeout"
    ok = client.post("/api/run", json={"program": "mpi_deadlock", "variant": "sendrecv", "params": {"workers": 2, "count": 100000}}).json()
    assert ok["status"] == "ok"


def test_history_records_runs():
    assert isinstance(client.get("/api/history").json(), list)
