#!/bin/sh
# Konsistente SQLite-Sicherung ohne Anhalten des Importers. Kein Überschreiben.
set -eu
umask 077
if [ "$#" -eq 1 ]; then
    target=$1
else
    target="finanzmonitor-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
fi
tmp=$(mktemp -- "$target.XXXXXX")
trap 'rm -f -- "$tmp"' EXIT
docker compose exec -T importer python -c '
import os, shutil, sqlite3, sys, tempfile
from pathlib import Path
src = Path(os.environ["FINMON_DB"])
with tempfile.TemporaryDirectory(dir=src.parent) as temp:
    file = Path(temp) / "backup.sqlite"
    read = sqlite3.connect(src.as_uri() + "?mode=ro", uri=True)
    copy = sqlite3.connect(file)
    read.backup(copy)
    if copy.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise RuntimeError("SQLite-Integritätsprüfung fehlgeschlagen")
    copy.close()
    read.close()
    with file.open("rb") as source:
        shutil.copyfileobj(source, sys.stdout.buffer)
' > "$tmp"
test -s "$tmp"
ln -- "$tmp" "$target"
printf 'Sicherung %s\n' "$target"
