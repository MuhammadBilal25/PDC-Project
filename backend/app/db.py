"""SQLite experiment history (scope: 'Results storage - SQLite')."""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(os.environ.get("PL_DB", Path(__file__).resolve().parent.parent / "parallellab.db"))
_lock = threading.Lock()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    return c


def init() -> None:
    with _lock, _conn() as c:
        c.execute("""CREATE TABLE IF NOT EXISTS runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL,
            kind TEXT NOT NULL,          -- run | benchmark
            program TEXT NOT NULL,
            variant TEXT,
            params TEXT,
            status TEXT,
            time_ms REAL,
            workers INTEGER,
            correct INTEGER,
            summary TEXT,                -- JSON (benchmark table or result line)
            environment TEXT
        )""")


def save(kind: str, program: str, variant: str, params: dict, status: str, time_ms=None,
         workers=None, correct=None, summary=None, environment=None) -> int:
    with _lock, _conn() as c:
        cur = c.execute(
            "INSERT INTO runs (created_at, kind, program, variant, params, status, time_ms, workers, correct, summary, environment)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (datetime.now(timezone.utc).isoformat(timespec="seconds"), kind, program, variant, json.dumps(params), status,
             time_ms, workers, None if correct is None else int(bool(correct)), json.dumps(summary),
             json.dumps(environment)))
        return cur.lastrowid


def history(limit: int = 100) -> list[dict]:
    with _lock, _conn() as c:
        rows = c.execute("SELECT * FROM runs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        for k in ("params", "summary", "environment"):
            d[k] = json.loads(d[k]) if d[k] else None
        d["correct"] = None if d["correct"] is None else bool(d["correct"])
        out.append(d)
    return out


def clear() -> None:
    with _lock, _conn() as c:
        c.execute("DELETE FROM runs")
