"""HTTP, Belegarchiv und transaktionale Veröffentlichung. Keine Web-Schreibschnittstelle."""

from __future__ import annotations

import gzip
import hashlib
import json
import math
import sqlite3
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urljoin, urlsplit

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

HOSTS = {
    "ec.europa.eu",
    "www.destatis.de",
    "www.bundesfinanzministerium.de",
    "www.bundeshaushalt.de",
    "www.bmas.de",
    "www.deutsche-rentenversicherung.de",
    "www.bundesgesundheitsministerium.de",
    "statistik.arbeitsagentur.de",
}
SCHEMA = 1


class InvalidData(ValueError):
    """Abruf technisch erfolgreich, aber keine belastbaren Werte."""


def require(condition, message):
    if not condition:
        raise InvalidData(message)


def number(value):
    require(
        type(value) in (float, int) and math.isfinite(value),
        f"Zahl fehlt oder ungültig: {str(value)[:50]}",
    )
    return value


def equal(a, b, epsilon=0.01):
    require(
        abs(number(a) - number(b)) <= epsilon,
        f"Abgleich {a} ≠ {b} (Toleranz {epsilon})",
    )


def iso():
    return datetime.now(UTC).isoformat(timespec="seconds")


def packed(payload):
    return json.dumps(
        payload,
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
        separators=(",", ":"),
    )


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


def norm(value):
    return " ".join(str(value or "").replace("\xad", "").split())


def allow_url(url):
    p = urlsplit(url)
    require(
        p.scheme == "https"
        and p.hostname in HOSTS
        and not p.username
        and not p.password
        and p.port in (None, 443),
        "Unerwartete Download-Domain",
    )
    return url


@dataclass
class Source:
    publisher: str
    title: str
    dataset: str
    url: str
    period: str
    updated: str | None
    status: str
    method: str
    data: dict | list


def initialize(path):
    Path(path).parent.mkdir(exist_ok=True, parents=True)
    db = sqlite3.connect(path, timeout=20)
    db.row_factory = sqlite3.Row
    # Rollback-Journal: Das Frontend benötigt weder Schreibrechte noch SHM-Dateien.
    db.executescript("""
      PRAGMA journal_mode=DELETE;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS blobs (
        hash TEXT PRIMARY KEY, content_gz BLOB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS http_cache (
        url TEXT PRIMARY KEY, hash TEXT REFERENCES blobs(hash), etag TEXT, modified TEXT
      );
      CREATE TABLE IF NOT EXISTS revisions (
        source TEXT, hash TEXT, first_seen TEXT NOT NULL, payload TEXT NOT NULL,
        PRIMARY KEY (source,hash)
      );
      CREATE TABLE IF NOT EXISTS evidence (
        source TEXT, revision TEXT, url TEXT, hash TEXT REFERENCES blobs(hash),
        PRIMARY KEY(source,revision,url),
        FOREIGN KEY(source,revision) REFERENCES revisions(source,hash)
      );
      CREATE INDEX IF NOT EXISTS evidence_hash ON evidence(hash);
      CREATE TABLE IF NOT EXISTS checks (
        source TEXT PRIMARY KEY, revision TEXT, checked TEXT NOT NULL,
        success TEXT, error TEXT, failures INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(source,revision) REFERENCES revisions(source,hash)
      );
      CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY, source TEXT NOT NULL, checked TEXT NOT NULL, result TEXT NOT NULL,
        revision TEXT, elapsed_ms INTEGER, retries INTEGER
      );
    """)
    return db


class Fetcher:
    """Nur feste Behörden-Hosts. Konditionale Requests, begrenzte Antworten und Wiederholungen."""

    def __init__(self, db):
        self.db = db
        self.files = {}
        self.pending = {}
        self.retries = 0
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": "Finanzmonitor-Deutschland/1.0 (+https://github.com/krisauseu/Finanzmonitor-Deutschland)"
            }
        )
        self.session.mount(
            "https://",
            HTTPAdapter(
                max_retries=Retry(
                    total=2,
                    backoff_factor=1,
                    backoff_max=5,
                    status_forcelist=(429, 500, 502, 503, 504),
                    allowed_methods={"GET"},
                    respect_retry_after_header=False,
                )
            ),
        )

    def retrieve(self, url, *, index=False):
        allow_url(url)
        if url in self.pending:
            return self.pending[url][0]
        cached = self.db.execute(
            "SELECT * FROM http_cache WHERE url=?", (url,)
        ).fetchone()
        headers = {}
        if cached and cached["etag"]:
            headers["If-None-Match"] = cached["etag"]
        if cached and cached["modified"]:
            headers["If-Modified-Since"] = cached["modified"]
        current = url
        start = time.monotonic()
        for _ in range(4):
            with self.session.get(
                current,
                headers=headers,
                stream=True,
                allow_redirects=False,
                timeout=(6, 20),
            ) as r:
                self.retries += len(r.raw.retries.history)
                if r.is_redirect:
                    current = allow_url(urljoin(current, r.headers["Location"]))
                    continue
                if r.status_code == 304 and cached:
                    raw = self.db.execute(
                        "SELECT content_gz FROM blobs WHERE hash=?", (cached["hash"],)
                    ).fetchone()
                    blob = gzip.decompress(raw[0])
                    require(
                        sha(blob) == cached["hash"], "Prüfsumme des HTTP-Cache ungültig"
                    )
                    etag, modified = cached["etag"], cached["modified"]
                else:
                    r.raise_for_status()
                    require(r.status_code == 200, "Keine vollständige Antwort")
                    chunks = bytearray()
                    for chunk in r.iter_content(65536):
                        chunks.extend(chunk)
                        require(
                            len(chunks) <= 16 * 1024 * 1024
                            and time.monotonic() - start < 90,
                            "Abruflimit überschritten",
                        )
                    blob = bytes(chunks)
                    etag, modified = (
                        r.headers.get("ETag"),
                        r.headers.get("Last-Modified"),
                    )
                require(bool(blob), "Leere Datei")
                digest = sha(blob)
                self.pending[url] = (blob, digest, etag, modified)
                if not index:
                    self.files[url] = digest
                return blob
        raise InvalidData("Zu viele Weiterleitungen")

    def page(self, url, *, index=True):
        return BeautifulSoup(
            self.retrieve(url, index=index).decode("utf-8-sig"), "lxml"
        )

    def links(self, url, *, index=True):
        doc = self.page(url, index=index)
        return [
            (norm(a.get_text(" ", strip=True)), urljoin(url, a["href"]))
            for a in doc.select("a[href]")
        ]

    def archive(self, db, source, revision):
        for url, (blob, digest, etag, modified) in self.pending.items():
            if not db.execute("SELECT 1 FROM blobs WHERE hash=?", (digest,)).fetchone():
                db.execute(
                    "INSERT INTO blobs VALUES(?,?)",
                    (digest, gzip.compress(blob, compresslevel=6)),
                )
            db.execute(
                "INSERT OR IGNORE INTO evidence VALUES(?,?,?,?)",
                (source, revision, url, digest),
            )
            previous = db.execute(
                "SELECT hash FROM http_cache WHERE url=?", (url,)
            ).fetchone()
            db.execute(
                "INSERT OR REPLACE INTO http_cache VALUES(?,?,?,?)",
                (url, digest, etag, modified),
            )
            # Wechselnde Navigationsseiten nur dann behalten, wenn sie einen Import belegen.
            if previous and previous[0] != digest and url not in self.files:
                db.execute(
                    """DELETE FROM blobs WHERE hash=? AND NOT EXISTS
                  (SELECT 1 FROM evidence WHERE evidence.hash=blobs.hash)
                  AND NOT EXISTS (SELECT 1 FROM http_cache WHERE http_cache.hash=blobs.hash)""",
                    (previous[0],),
                )


class Replay(Fetcher):
    """Erneutes Parsen der archivierten Belege ohne Zugriff auf das Netz."""

    def __init__(self, db, source, revision):
        super().__init__(db)
        self.source = source
        self.revision = revision

    def retrieve(self, url, *, index=False):
        allow_url(url)
        row = self.db.execute(
            """SELECT b.hash,content_gz FROM blobs b JOIN evidence e ON b.hash=e.hash
            WHERE e.source=? AND e.revision=? AND e.url=?""",
            (self.source, self.revision, url),
        ).fetchone()
        require(row is not None, "Originalbeleg fehlt: " + url)
        content = gzip.decompress(row[1])
        require(sha(content) == row[0], "Prüfsumme ungültig")
        if not index:
            self.files[url] = row[0]
        return content


def publish(db, key, source, http, started):
    now = iso()
    payload = {
        **vars(source),
        "schema": SCHEMA,
        "files": [{"url": u, "sha256": v} for u, v in sorted(http.files.items())],
    }
    allow_url(source.url)
    require(payload["files"] and source.data and source.period, "Unvollständige Quelle")
    encoded = packed(payload)
    revision = sha(encoded.encode())
    with db:
        db.execute("BEGIN IMMEDIATE")
        active = db.execute(
            "SELECT r.payload FROM checks c JOIN revisions r ON r.source=c.source AND r.hash=c.revision WHERE c.source=?",
            (key,),
        ).fetchone()
        if active:
            old = json.loads(active[0])
            # Destatis erzeugt pro Abruf einen neuen HTML-Zeitstempel. Bei derselben
            # Tabelle bleibt der erste unveränderte Beleg dieser Revision maßgeblich.
            if key == "destatis" and {**payload, "files": old["files"]} == old:
                encoded = active[0]
                revision = sha(encoded.encode())
                http.pending.clear()
            require(old["dataset"] == source.dataset, "Quellenwechsel separat prüfen")
            require(
                source.period >= old["period"], "Bezugszeitraum würde zurückspringen"
            )
            if source.updated and old["updated"] and old["period"] == source.period:
                require(source.updated >= old["updated"], "Veraltete Revision")
        db.execute(
            "INSERT OR IGNORE INTO revisions VALUES(?,?,?,?)",
            (key, revision, now, encoded),
        )
        http.archive(db, key, revision)
        db.execute(
            "INSERT OR REPLACE INTO checks VALUES(?,?,?,?,NULL,0)",
            (key, revision, now, now),
        )
        db.execute(
            "INSERT INTO runs (source,checked,result,revision,elapsed_ms,retries) VALUES(?,?,'ok',?,?,?)",
            (
                key,
                now,
                revision,
                round((time.monotonic() - started) * 1000),
                http.retries,
            ),
        )
    return revision


def record_error(db, key, error, started, retries):
    now = iso()
    with db:
        db.execute(
            """INSERT INTO checks(source,checked,error,failures) VALUES (?,?,?,1)
          ON CONFLICT(source) DO UPDATE SET checked=excluded.checked,error=excluded.error,failures=checks.failures+1""",
            (key, now, error),
        )
        db.execute(
            "INSERT INTO runs(source,checked,result,elapsed_ms,retries) VALUES(?,?,?,?,?)",
            (key, now, error, round((time.monotonic() - started) * 1000), retries),
        )


def ingest(db, key, reader, fetcher=Fetcher, validator=None):
    start = time.monotonic()
    http = fetcher(db)
    try:
        source = reader(http)
        if validator:
            validator(db, key, source)
        rev = publish(db, key, source, http, start)
        print(
            f"{key:14} OK  {source.period}  {rev[:12]}  {len(http.files)} Beleg(e)",
            flush=True,
        )
        return True
    except Exception as exc:  # noqa: BLE001 - jeder Quellenfehler muss isoliert bleiben
        error = (
            "Abruf fehlgeschlagen"
            if isinstance(exc, requests.RequestException)
            else "Datenprüfung fehlgeschlagen"
        )
        record_error(db, key, error, start, http.retries)
        print(f"{key:14} {error} – {type(exc).__name__}: {str(exc)[:280]}", flush=True)
        return False
    finally:
        http.session.close()


def export(db):
    result = {}
    for (
        row
    ) in db.execute("""SELECT c.*,r.payload,r.first_seen FROM checks c JOIN revisions r
                         ON r.source=c.source AND r.hash=c.revision ORDER BY c.source"""):
        require(
            sha(row["payload"].encode()) == row["revision"],
            "Hash der veröffentlichten Revision ungültig",
        )
        result[row["source"]] = {
            **json.loads(row["payload"]),
            "hash": row["revision"],
            "firstSeen": row["first_seen"],
            "checked": row["checked"],
            "success": row["success"],
            "error": row["error"],
        }
    return result
