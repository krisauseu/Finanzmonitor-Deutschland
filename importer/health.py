"""Veraltete oder nie geprüfte Quellen erkennen. Einzelne Störungen stehen in /api/health."""

import os
import sqlite3

from .__main__ import SOURCES

with sqlite3.connect("file:" + os.environ["FINMON_DB"] + "?mode=ro", uri=True) as db:
    fresh = {
        key
        for (key,) in db.execute(
            "SELECT source FROM checks WHERE julianday(checked) > julianday('now') - 1.5"
        )
    }
    raise SystemExit(0 if set(SOURCES) <= fresh else 1)
