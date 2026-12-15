"""python -m importer [--loop | --export DATEI | --verify]"""

import argparse
import json
import os
import signal
import sys
from datetime import UTC, datetime
from pathlib import Path
from threading import Event

from . import eurostat as eu
from . import germany as de
from . import social as so
from .core import Replay, equal, export, ingest, initialize, packed, require, sha

SOURCES = {
    "national": eu.national,
    "destatis": de.destatis,
    "economy": eu.economy,
    "population": eu.population,
    "debt": lambda fetch: eu.quarterly(fetch, debt=True),
    "quarterly": eu.quarterly,
    "functions": eu.functions,
    "taxes": de.taxes,
    "states": de.states,
    "federal": de.federal,
    "ministries": de.ministries,
    "social": so.social,
    "pension": so.pension,
    "health": so.health,
    "care": so.care,
    "labour": so.labour,
}


def compare_national(national, destatis):
    for row in destatis:
        eur = next((e for e in national if e["year"] == row["year"]), None)
        require(eur, "Referenzjahr fehlt")
        for a, b in [
            ("income", "TR"),
            ("expenses", "TE"),
            ("balance", "B9"),
            ("contributions", "D61REC"),
        ]:
            equal(eur[b], row[a], 5.1)
        equal(eur["D2REC"] + eur["D5REC"], row["taxes"], 5.1)


def compare_plans(federal, plans):
    for plan in plans:
        key = {"actual": "prior", "target": "budget"}.get(plan["kind"])
        if key and plan["year"] == federal["year"] - int(key == "prior"):
            equal(plan["total"], federal[key]["expenses"], 0.01)


def compare_previous(db, key, source):
    """Vergleiche bei gleichem Revisionsstand vor dem Freigeben der zweiten Quelle."""
    if key not in ("national", "destatis", "ministries"):
        return
    other = {"national": "destatis", "destatis": "national", "ministries": "federal"}[
        key
    ]
    row = db.execute(
        """SELECT r.payload,c.revision FROM checks c JOIN revisions r
                 ON r.source=c.source AND r.hash=c.revision WHERE c.source=?""",
        (other,),
    ).fetchone()
    if not row:
        return
    require(
        sha(row["payload"].encode()) == row["revision"], "Kontrollrevision ungültig"
    )
    previous = json.loads(row["payload"])
    if key == "ministries":
        compare_plans(previous["data"], source.data)
    elif previous["updated"] == source.updated and previous["period"] == source.period:
        if key == "national":
            compare_national(source.data, previous["data"])
        else:
            compare_national(previous["data"], source.data)


def verify(db):
    import gzip

    result = export(db)
    require(set(result) == set(SOURCES), "Unvollständiger Import")
    for key, source in result.items():
        require(not source["error"], key + " fehlerhaft")
        for f in source["files"]:
            data = db.execute(
                "SELECT content_gz FROM blobs WHERE hash=?", (f["sha256"],)
            ).fetchone()
            require(
                data and sha(gzip.decompress(data[0])) == f["sha256"],
                "Beleg fehlt oder beschädigt",
            )
        archived = Replay(db, key, source["hash"])
        try:
            rebuilt = vars(SOURCES[key](archived))
            require(
                archived.files == {f["url"]: f["sha256"] for f in source["files"]},
                "Quelldateien abweichend: " + key,
            )
            require(
                all(source[k] == v for k, v in rebuilt.items()),
                "Reproduktion abweichend: " + key,
            )
        finally:
            archived.session.close()
    compare_national(result["national"]["data"], result["destatis"]["data"])
    compare_plans(result["federal"]["data"], result["ministries"]["data"])
    print(
        f"{len(result)} Importe offline reproduziert. Beleg-Hashes, Destatis/Eurostat und Einzelpläne/U8 geprüft."
    )
    return result


def due(db, key):
    check = db.execute(
        "SELECT checked,error FROM checks WHERE source=?", (key,)
    ).fetchone()
    if not check:
        return True
    try:
        checked = datetime.fromisoformat(check["checked"])
    except (ValueError, TypeError):
        return True
    # Ältere SQL-Zeitstempel ohne explizite Zone sind UTC.
    if checked.tzinfo is None:
        checked = checked.replace(tzinfo=UTC)
    age = (datetime.now(UTC) - checked).total_seconds()
    if age < -300:
        return True
    return age >= (3600 if check["error"] else 86400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", default=os.getenv("FINMON_DB", "data/monitor.sqlite"))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--loop", action="store_true")
    mode.add_argument(
        "--once", action="store_true", help="Alle Quellen einmal prüfen (Standard)"
    )
    mode.add_argument("--export", type=Path)
    mode.add_argument("--verify", action="store_true")
    parser.add_argument("--source", choices=list(SOURCES), action="append")
    parser.add_argument(
        "--file", help="SHA-256 eines archivierten Originalbelegs, Ausgabe auf stdout"
    )
    args = parser.parse_args()
    db = initialize(args.db)
    if args.file:
        import gzip

        content = gzip.decompress(
            db.execute(
                "SELECT content_gz FROM blobs WHERE hash=?", (args.file,)
            ).fetchone()[0]
        )
        require(sha(content) == args.file, "Beleg beschädigt")
        sys.stdout.buffer.write(content)
        return 0
    if args.verify or args.export:
        sources = verify(db)
        if args.export:
            args.export.write_text(packed(sources) + "\n", encoding="utf-8")
        return 0
    halt = Event()
    if args.loop:
        signal.signal(signal.SIGTERM, lambda *_: halt.set())
        signal.signal(signal.SIGINT, lambda *_: halt.set())
    while not halt.is_set():
        ok = True
        for key in args.source or SOURCES:
            if halt.is_set():
                break
            if args.loop and not due(db, key):
                continue
            if not ingest(db, key, SOURCES[key], validator=compare_previous):
                ok = False
        if not args.loop:
            return 0 if ok else 1
        halt.wait(300)
    return 0


if __name__ == "__main__":
    sys.exit(main())
