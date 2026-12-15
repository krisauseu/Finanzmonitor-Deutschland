"""Offline-Tests der Importe. Vollständiger Test mit Originaldateien per python -m importer --verify."""

import gzip
import io
import json
import sqlite3
import unittest
from contextlib import redirect_stdout
from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock, patch

import requests

from importer.__main__ import (
    SOURCES,
    compare_national,
    compare_plans,
    compare_previous,
    due,
)
from importer.core import (
    Fetcher,
    InvalidData,
    Replay,
    Source,
    allow_url,
    export,
    ingest,
    initialize,
    number,
    packed,
    sha,
)
from importer.eurostat import Cube, load
from importer.germany import parse_plan
from importer.helpers import german_date, row_named

URL = "https://ec.europa.eu/eurostat"
SEED = json.loads((Path(__file__).parents[1] / "lib/verified.json").read_text())


def fixture():
    return {
        "version": "2.0",
        "class": "dataset",
        "id": ["geo", "time", "na_item"],
        "size": [1, 2, 2],
        "updated": "2026-03-22T11:00:00+0100",
        "dimension": {
            "na_item": {"category": {"index": {"TR": 1, "TE": 0}}},
            "geo": {"category": {"index": ["DE"]}},
            "time": {"category": {"index": ["2025", "2024"]}},
        },
        "value": {"0": 2270044, "1": 2137940, "3": 0},
        "status": {"0": "p b", "1": "p"},
    }


class ParsingTests(unittest.TestCase):
    def test_jsonstat_sparse_reversed_axis_and_status(self):
        c = Cube(fixture())
        self.assertEqual(list(c.periods("2024")), ["2024", "2025"])
        self.assertEqual(c.get(time="2025", na_item="TR"), 2137940)
        self.assertEqual(c.get(time="2025", na_item="TE"), 2270044)
        self.assertEqual(c.status(), "b p")
        self.assertEqual(c.get(time="2024", na_item="TR"), 0)
        with self.assertRaises(InvalidData):
            c.get(time="2024", na_item="TE")
        for kwargs in (
            {"time": "2024"},
            {"time": "2024", "na_item": "X"},
            {"country": "DE"},
        ):
            with self.assertRaises(InvalidData):
                c.get(**kwargs)

    def test_dense_values_and_invalid_axis(self):
        j = fixture()
        j.update(value=[1, 2, 3, 4], status=[None, None, "p", None])
        self.assertEqual(Cube(j).get(na_item="TE", time="2024"), 3)
        j["dimension"]["na_item"]["category"]["index"]["TR"] = 0
        with self.assertRaises(InvalidData):
            Cube(j)

    def test_quarter_gaps_and_geography(self):
        j = fixture()
        j["dimension"]["time"]["category"]["index"] = ["2024-Q4", "2025-Q1"]
        self.assertEqual(list(Cube(j).periods("2024-Q4")), ["2024-Q4", "2025-Q1"])
        j["dimension"]["time"]["category"]["index"] = ["2024-Q4", "2025-Q2"]
        with self.assertRaises(InvalidData):
            list(Cube(j).periods("2024-Q4"))
        j["dimension"]["geo"]["category"]["index"] = ["FR"]
        h = MagicMock()
        h.retrieve.return_value = packed(j)
        with self.assertRaises(InvalidData):
            load(h, "gov_10q_ggdebt", "2024-Q4")

    def test_labels_dates_and_missing_values(self):
        for v in (None, False, "0", float("inf"), float("nan")):
            with self.assertRaises(InvalidData):
                number(v)
        with self.assertRaises(InvalidData):
            row_named([["A 1"], ["A 2"]], "A")
        self.assertEqual(german_date("Stand 4. März 2026"), "2026-03-04")
        self.assertEqual(german_date(datetime(2026, 1, 2)), "2026-01-02")
        self.assertEqual(german_date("01.11.2026"), "2026-11-01")
        with self.assertRaises(ValueError):
            german_date("32.12.2026")
        with self.assertRaises(InvalidData):
            parse_plan(b"<!DOCTYPE haushalt><haushalt/>", 2025, "actual")

    def test_fixed_authorities(self):
        for raw in (
            "http://ec.europa.eu",
            "https://www.destatis.de.invalid",
            "https://example.org",
            "https://ec.europa.eu:8443",
            "https://user@ec.europa.eu",
        ):
            with self.assertRaises(InvalidData):
                allow_url(raw)
        for key in SOURCES:
            allow_url(SEED[key]["url"])
            for f in SEED[key]["files"]:
                allow_url(f["url"])

    def test_reference_totals_and_integrity(self):
        self.assertEqual(set(SOURCES), set(SEED))
        for key, row in SEED.items():
            raw = {
                k: v
                for k, v in row.items()
                if k not in ["hash", "firstSeen", "checked", "success", "error"]
            }
            self.assertEqual(sha(packed(raw).encode()), row["hash"], key)
            self.assertTrue(row["files"])
            self.assertIsNone(row["error"])
        compare_national(SEED["national"]["data"], SEED["destatis"]["data"])
        compare_plans(SEED["federal"]["data"], SEED["ministries"]["data"])
        with self.assertRaises(InvalidData):
            compare_plans(
                SEED["federal"]["data"],
                [
                    {
                        "kind": "target",
                        "year": SEED["federal"]["data"]["year"],
                        "total": 1,
                    }
                ],
            )
        with self.assertRaises(InvalidData):
            compare_national(
                SEED["national"]["data"],
                [{**SEED["destatis"]["data"][-1], "income": 1}],
            )


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.db = initialize(":memory:")
        self.addCleanup(self.db.close)
        self.out = io.StringIO()
        self.enterContext(redirect_stdout(self.out))

    def ingest_sample(
        self, period="2025", date="2026-10-21", dataset="VGR", value=2137940
    ):
        def read(h):
            raw = packed({"TR": value}).encode()
            h.pending[URL] = (raw, sha(raw), '"xyz"', None)
            h.files[URL] = sha(raw)
            return Source(
                "Test",
                "Test",
                dataset,
                URL,
                period,
                date,
                "Test",
                "Test",
                {"TR": value},
            )

        return ingest(self.db, "test", read)

    def count(self, table):
        return self.db.execute("SELECT COUNT(*) FROM " + table).fetchone()[0]

    def test_idempotent_archive_and_revision_replay(self):
        self.assertTrue(due(self.db, "test"))
        self.assertTrue(self.ingest_sample())
        first = export(self.db)["test"]
        self.assertFalse(due(self.db, "test"))
        self.assertTrue(self.ingest_sample())
        self.assertEqual(self.count("revisions"), 1)
        self.assertEqual(self.count("runs"), 2)
        self.assertTrue(self.ingest_sample(date="2026-11-01", value=2137941))
        self.assertEqual(self.count("revisions"), 2)
        self.assertEqual(self.count("blobs"), 2)
        old = Replay(self.db, "test", first["hash"])
        self.addCleanup(old.session.close)
        self.assertEqual(json.loads(old.retrieve(URL)), first["data"])
        with self.assertRaises(InvalidData):
            old.retrieve(URL + "/missing")
        self.db.execute("UPDATE blobs SET content_gz=?", (gzip.compress(b"broken"),))
        with self.assertRaises(InvalidData):
            old.retrieve(URL)

    def test_failure_retains_good_row_and_recovers(self):
        def outage(_):
            raise requests.Timeout("Test")

        self.assertFalse(ingest(self.db, "test", outage))
        self.assertNotIn("test", export(self.db))
        self.assertTrue(self.ingest_sample())
        last = export(self.db)["test"]
        self.assertFalse(ingest(self.db, "test", outage))
        for kw in [
            {"period": "2024"},
            {"date": "2026-09-10"},
            {"dataset": "Andere Reihe"},
        ]:
            self.assertFalse(self.ingest_sample(**kw))
        current = export(self.db)["test"]
        for field in ("success", "hash", "data"):
            self.assertEqual(current[field], last[field])
        self.assertEqual(current["error"], "Datenprüfung fehlgeschlagen")
        self.assertEqual(self.count("revisions"), 1)
        with self.db:
            self.db.execute("UPDATE checks SET checked=datetime('now','-2 hours')")
        self.assertTrue(due(self.db, "test"))
        self.assertTrue(self.ingest_sample())
        self.assertIsNone(export(self.db)["test"]["error"])

    def test_atomic_rollback_and_integrity(self):
        self.assertTrue(self.ingest_sample())
        with patch.object(
            Fetcher, "archive", side_effect=sqlite3.IntegrityError("Test")
        ):
            self.assertFalse(self.ingest_sample(date="2026-11-10", value=2137941))
        self.assertEqual(self.count("revisions"), 1)
        self.assertEqual(export(self.db)["test"]["data"]["TR"], 2137940)
        self.db.execute("UPDATE revisions SET payload='{}'")
        with self.assertRaises(InvalidData):
            export(self.db)

    def test_http_304_uses_verified_cache(self):
        self.assertTrue(self.ingest_sample())
        h = Fetcher(self.db)
        self.addCleanup(h.session.close)
        with patch.object(h.session, "get") as get:
            r = get.return_value.__enter__.return_value
            r.status_code = 304
            r.is_redirect = False
            r.raw.retries.history = []
            self.assertEqual(json.loads(h.retrieve(URL)), {"TR": 2137940})
            self.assertEqual(get.call_args.kwargs["headers"]["If-None-Match"], '"xyz"')

    def test_cross_release_validation(self):
        f = SEED["federal"]
        raw = packed(f).encode()
        digest = sha(raw)
        self.db.execute(
            "INSERT INTO revisions VALUES (?,?,?,?)",
            ("federal", digest, f["firstSeen"], raw.decode()),
        )
        self.db.execute(
            "INSERT INTO checks VALUES (?,?,?,?,NULL,0)",
            ("federal", digest, f["checked"], f["success"]),
        )
        valid = MagicMock(data=SEED["ministries"]["data"])
        compare_previous(self.db, "ministries", valid)
        bad = MagicMock(
            data=[{"kind": "actual", "year": f["data"]["year"] - 1, "total": 1}]
        )
        with self.assertRaises(InvalidData):
            compare_previous(self.db, "ministries", bad)


if __name__ == "__main__":
    unittest.main()
