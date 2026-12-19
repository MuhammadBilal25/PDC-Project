"""Whitelist of predefined native programs the backend is allowed to run.

Users never send source code. They pick a program id, a variant from a fixed list
and integer parameters that are range-checked here (scope section 9: Security).
"""

from __future__ import annotations

P = lambda name, label, lo, hi, default: {"name": name, "label": label, "min": lo, "max": hi, "default": default}

WORKERS = P("workers", "Threads", 1, 32, 4)
RANKS = P("workers", "MPI ranks (-np)", 2, 8, 4)

PROGRAMS: dict[str, dict] = {
    "seqpar": {
        "title": "Sequential vs Pthreads sum",
        "source": "seqpar.c", "kind": "native", "tech": "Pthreads",
        "variants": ["seq", "pthreads"], "baseline": {"variant": "seq"},
        "params": [P("n", "Elements", 1000, 20_000_000, 2_000_000), WORKERS],
        "argv": ["{variant}", "{n}", "{workers}"],
    },
    "sort": {
        "title": "Parallel merge sort",
        "source": "sort.c", "kind": "native", "tech": "Pthreads / OpenMP",
        "variants": ["seq", "pthreads", "openmp"], "baseline": {"variant": "seq"},
        "params": [P("n", "Array size", 10, 20_000_000, 2_000_000), WORKERS],
        "argv": ["{variant}", "{n}", "{workers}"],
    },
    "race": {
        "title": "Shared counter race condition",
        "source": "race.c", "kind": "native", "tech": "Pthreads",
        "variants": ["unsafe", "mutex", "atomic"],
        "params": [P("iters", "Increments per thread", 1, 10_000_000, 1_000_000), WORKERS],
        "argv": ["{variant}", "{iters}", "{workers}"],
    },
    "semaphore": {
        "title": "Mutex vs counting semaphore",
        "source": "semaphore.c", "kind": "native", "tech": "Pthreads",
        "variants": ["mutex", "semaphore"],
        "params": [P("workers", "Threads", 1, 32, 6), P("permits", "Semaphore permits", 1, 16, 2),
                   P("rounds", "Entries per thread", 1, 2000, 50)],
        "argv": ["{variant}", "{workers}", "{permits}", "{rounds}"],
    },
    "prodcons": {
        "title": "Bounded-buffer producer-consumer",
        "source": "prodcons.c", "kind": "native", "tech": "Pthreads",
        "variants": ["semaphore", "condvar"],
        "params": [P("producers", "Producers", 1, 16, 2), P("consumers", "Consumers", 1, 16, 2),
                   P("buffer", "Buffer size", 1, 10_000, 5), P("items", "Items per producer", 1, 1_000_000, 20_000)],
        "argv": ["{variant}", "{producers}", "{consumers}", "{buffer}", "{items}"],
        "workers_from": ["producers", "consumers"],
    },
    "omp": {
        "title": "OpenMP loop: reduction and scheduling",
        "source": "omp_demo.c", "kind": "native", "tech": "OpenMP",
        "variants": ["seq", "reduction", "static", "dynamic", "guided"], "baseline": {"variant": "seq"},
        "params": [P("n", "Iterations", 100, 5_000_000, 200_000), WORKERS, P("chunk", "Chunk size (0 = default)", 0, 100_000, 0)],
        "argv": ["{variant}", "{n}", "{workers}", "{chunk}"],
    },
    "matmul": {
        "title": "Matrix multiplication (shared memory)",
        "source": "matmul.c", "kind": "native", "tech": "Pthreads / OpenMP",
        "variants": ["seq", "pthreads", "openmp"], "baseline": {"variant": "seq"},
        "params": [P("n", "Matrix size n x n", 2, 1500, 400), WORKERS],
        "argv": ["{variant}", "{n}", "{workers}"],
    },
    "loadbal": {
        "title": "Static vs dynamic load balancing",
        "source": "loadbal.c", "kind": "native", "tech": "Pthreads",
        "variants": ["static", "dynamic"],
        "params": [P("tasks", "Tasks", 1, 2000, 64), WORKERS, P("imbalance", "Imbalance %", 0, 100, 80)],
        "argv": ["{variant}", "{tasks}", "{workers}", "{imbalance}"],
    },
    "mpi_p2p": {
        "title": "MPI point-to-point",
        "source": "mpi_p2p.c", "kind": "mpi", "tech": "Open MPI",
        "variants": ["blocking", "nonblocking"],
        "params": [RANKS, P("count", "Ints per message", 1, 1_000_000, 1000)],
        "argv": ["{variant}", "{count}"],
    },
    "mpi_collective": {
        "title": "MPI collectives",
        "source": "mpi_collective.c", "kind": "mpi", "tech": "Open MPI",
        "variants": ["all", "bcast", "scatter", "gather", "reduce", "barrier"],
        "params": [RANKS, P("per", "Elements per rank", 1, 100_000, 4)],
        "argv": ["{variant}", "{per}"],
    },
    "mpi_ring": {
        "title": "MPI ring token passing",
        "source": "mpi_ring.c", "kind": "mpi", "tech": "Open MPI",
        "variants": ["ring"],
        "params": [RANKS, P("laps", "Laps", 1, 10_000, 3)],
        "argv": ["{laps}"],
    },
    "mpi_deadlock": {
        "title": "MPI deadlock and avoidance",
        "source": "mpi_deadlock.c", "kind": "mpi", "tech": "Open MPI",
        "variants": ["deadlock", "ordered", "nonblocking", "sendrecv"],
        "params": [P("workers", "MPI ranks (even)", 2, 8, 2), P("count", "Ints per message", 1, 1_000_000, 100_000)],
        "argv": ["{variant}", "{count}"],
        "even_workers": True,
        "timeout": 6,
    },
    "mpi_matmul": {
        "title": "Matrix multiplication (MPI row blocks)",
        "source": "mpi_matmul.c", "kind": "mpi", "tech": "Open MPI",
        "variants": ["rows"], "baseline": {"workers": 1},
        "params": [P("workers", "MPI ranks (-np)", 1, 8, 4), P("n", "Matrix size n x n", 2, 1000, 300)],
        "argv": ["{n}"],
    },
    "vector_add": {
        "title": "CUDA vector addition (optional)",
        "source": "vector_add.cu", "kind": "cuda", "tech": "CUDA",
        "variants": ["gpu"],
        "params": [P("n", "Elements", 1, 50_000_000, 1_048_576), P("tpb", "Threads per block", 32, 1024, 256)],
        "argv": ["{n}", "{tpb}"],
    },
}


class ValidationError(ValueError):
    pass


def validate(program: str, variant: str | None, params: dict) -> tuple[dict, str, dict]:
    """Return (spec, variant, clean_params) or raise ValidationError."""
    spec = PROGRAMS.get(program)
    if spec is None:
        raise ValidationError(f"Unknown program '{program}'.")
    variant = variant or spec["variants"][0]
    if variant not in spec["variants"]:
        raise ValidationError(f"Variant must be one of {spec['variants']}.")
    clean = {}
    for p in spec["params"]:
        raw = params.get(p["name"], p["default"])
        try:
            val = int(raw)
        except (TypeError, ValueError):
            raise ValidationError(f"{p['label']} must be an integer.")
        if not p["min"] <= val <= p["max"]:
            raise ValidationError(f"{p['label']} must be between {p['min']} and {p['max']}.")
        clean[p["name"]] = val
    if spec.get("even_workers") and clean.get("workers", 2) % 2:
        raise ValidationError("This demo needs an even number of MPI ranks.")
    return spec, variant, clean


def public_catalog() -> list[dict]:
    keys = ("title", "kind", "tech", "variants", "params", "baseline")
    return [{"id": k, **{x: v[x] for x in keys if x in v}} for k, v in PROGRAMS.items()]
