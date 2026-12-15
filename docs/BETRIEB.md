# Betrieb

## Start und Update

Auf `feichti-app` läuft das Compose-Projekt `finanzmonitor`. Es veröffentlicht nur `127.0.0.1:3180`. Das persistente Volume `finanzmonitor_statistics` enthält die SQLite-Datei samt Belegen. Der Importer darf sie schreiben, der Webcontainer nur lesen. Beide Dienste laufen als UID 10001, mit schreibgeschütztem Root-Dateisystem und begrenzten Ressourcen.

```sh
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 240
docker compose ps
curl -fsS http://127.0.0.1:3180/api/health
docker compose exec -T importer python -m importer --verify
```

Beim ersten Start gehen 16 unabhängige Importe ins Netz. Bis dahin zeigt die App den mitgelieferten, geprüften Stand und einen Hinweis. `--verify` benötigt alle erfolgreichen Erstimporte. Bei Ausfall einer einzelnen Quelle siehe unten. Ein Update erfolgt nach Sicherung mit dem gewünschten Git-Stand und demselben `up`-Befehl. Für ein Rollback die vorherige Revision in einem sauberen Arbeitsverzeichnis auschecken und erneut bauen. Das Volume bleibt erhalten. `docker compose down -v` würde es löschen.

Die optionale `.env` kann zwei veröffentlichte HTTPS-Links des Betreibers für die Fußzeile enthalten. Siehe [Beispiel](../.env.example). Nach Änderungen `docker compose up -d web` ausführen. DNS-Zugangsdaten gehören nicht in die Anwendung.

## Domain und TLS

`finmon.feichti.dev` hat einen A-Eintrag auf die öffentliche IPv4-Adresse von `feichti-app`. Technitium verwaltet die Zone. Der installierte Host-Caddy übernimmt die Weiterleitung von HTTP auf HTTPS, ACME und die Erneuerung. Nur der [eigene Hostblock](../deploy/Caddyfile) gehört zusätzlich in die vorhandene Konfiguration. Die Datei im Repository allein ist keine Gesamtkonfiguration. Bestehende Regeln erhalten und vor einer Änderung die aktive und gespeicherte Konfiguration abgleichen und sichern.

```sh
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
curl -fsS https://finmon.feichti.dev/api/health
```

Ein normales App-Update benötigt keinen Caddy-Reload. Der Host erlaubt GET und HEAD, komprimiert Antworten und erlaubt Vorschau-Frames nur auf demselben Ursprung. Es gibt keinen öffentlichen Schreib- oder Importendpunkt.

## Aktualisierung und Störungen

- Der Importer prüft alle fünf Minuten, was fällig ist. Pro Quelle sind regulär 24 Stunden, nach Fehlern eine Stunde vorgesehen. Zeitstempel in der Datenbank sind UTC. Die Oberfläche zeigt Berliner Zeit.
- `/api/health` liefert `status`, `sources`, `warnings` und `lastSuccess`. Bei `degraded` bleibt der HTTP-Status 200, weil die App weiterhin geprüfte Daten ausliefert. Für Datenalarme das JSON-Feld auswerten. Docker prüft den Betrieb der Prozesse und die Aktualität der Prüfversuche.
- Fehler bei Download, Tabelle, Zeitraum, Plausibilität oder Zuordnung lassen die vorherige Revision aktiv. Nach 36 Stunden ohne Erfolg erscheint ebenfalls ein Hinweis. Bei fehlender oder unlesbarer Datenbank dient [lib/verified.json](../lib/verified.json) als gekennzeichneter Rückfallstand. Geöffnete Seiten laden höchstens alle fünf Minuten regulär nach und zusätzlich bei wiederhergestellter Verbindung. Die Uhren laufen lokal.
- Bei Fehlern zuerst die betroffene Quelle und den letzten Erfolg unter [Quellen](https://finmon.feichti.dev/quellen) prüfen. Formatänderungen im passenden Adapter unter `importer/` nachvollziehen. Anschließend die betroffene Quelle neu lesen und alle Belege gegenprüfen.

```sh
docker compose logs --tail=80 importer web
docker compose exec -T importer python -m importer --once --source taxes
docker compose exec -T importer python -m importer --verify
docker compose exec -T importer python -m pip --no-cache-dir check
```

Ohne `--source` prüft `--once` alle Quellen. `--verify` parst die archivierten Originale und Verzeichnisse erneut ohne Netz und vergleicht die Ergebnisse. Es verlangt einen vollständigen, fehlerfreien Stand. Um einen einzelnen Beleg zu extrahieren, unter `/quellen` die SHA-256-Prüfsumme der **Originaldatei** wählen. Dann `docker compose exec -T importer python -m importer --file "$HASH" > beleg` und `sha256sum beleg` ausführen. Der Hash der Datenrevision bezieht sich auf die normalisierten Daten samt Dateiliste und Metadaten.

## Sicherung und Wiederherstellung

Vor Updates und regelmäßig eine Sicherung außerhalb des Projekts aufbewahren. Das [Skript](../scripts/backup.sh) verwendet das SQLite-Backup-Verfahren, prüft die Konsistenz und überschreibt keine vorhandene Datei. Die Belege und Revisionshistorie wachsen mit der Zahl der Veröffentlichungen. Freien Speicher überwachen. Die Originalbelege bleiben intern.

```sh
./scripts/backup.sh /sicherungen/finanzmonitor-2026-12-15.sqlite
```

Nur im Wiederherstellungsfall und mit freigegebener Sicherung aus einem vollständig geprüften Stand die folgenden Schritte ausführen. Sie ersetzen die Projektdatenbank nach erfolgreicher Prüfung. Vorher den aktuellen Stand separat sichern.

```sh
docker compose stop web importer
docker compose run --rm -T --no-deps --entrypoint sh importer -ec '
  file=$(mktemp /data/restore.XXXXXX)
  trap "rm -f -- $file" EXIT
  cat > "$file"
  python -m importer --db "$file" --verify
  mv "$file" /data/monitor.sqlite
' < /sicherungen/finanzmonitor-2026-12-15.sqlite
docker compose up -d --wait --wait-timeout 240
curl -fsS http://127.0.0.1:3180/api/health
```

## OBS

`https://finmon.feichti.dev/stream` als Browserquelle mit 1920 × 1080 und 30 Bildern/s verwenden. 1280 × 720 skaliert proportional. Bei anderen Seitenverhältnissen bleiben Ränder. Cursor und Navigation sind in der Aufnahme ausgeblendet. In [Studio](https://finmon.feichti.dev/studio) Dauer, Reihenfolge und Bewegung wählen, URL kopieren und in die externe Browserquelle einsetzen. Eine Änderung im Studio beeinflusst eine bereits laufende Quelle erst nach Übernahme der neuen URL.

| URL-Parameter | Wirkung |
| --- | --- |
| `scene=schulden` | Nur diese Szene zeigen |
| `scenes=fluss,bund,laender&seconds=180,120,90` | Reihenfolge mit je 2 bis 3.600 ganzen Sekunden. Für fehlende Werte gilt die Standarddauer der jeweiligen Szene. |
| `pause=1` | Erste aktive Szene halten. Die Finanzuhren zählen weiter. |
| `reduced=1` | Ohne Lichtbewegung und Überblendungen. Einzelne Meldungen wechseln im Ticker. |

Ohne Parameter gilt `fluss,steuern,soziales,bund,schulden,zeitreise` mit `180,120,120,120,60,120` Sekunden. Ab 60 Sekunden Laufzeit der Sozialszene erscheinen nacheinander Gesamtzeile und fünf Zweige. Die optionale Länderkarte erhält standardmäßig 90 Sekunden. Die Regie startet keinen Livestream.

## Entwicklung und Tests

Für lokale Entwicklung Node ab 22.18, empfohlen Node 24, sowie Python 3.14 verwenden. Die Browserprüfungen erwarten den Produktionsbuild unter `127.0.0.1:3180`. Die Container und das Entwicklungsverzeichnis verwenden getrennte Datenbanken.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r importer/requirements.txt
npm ci
npm run check
python -m importer --once
python -m importer --verify
npx playwright install chromium webkit
npm run test:browser
FINMON_BROWSER=webkit npm run test:browser -- tests/pages.spec.ts
npm run dev
```

`npm run dev` bindet an `127.0.0.1:3181`. `FINMON_BASE_URL` überschreibt die Playwright-Zieladresse. `FINMON_SCREENSHOTS` ist ein optionaler Ausgabeordner für die 16:9-Aufnahmen der Tests mit beschleunigter Uhr. Die Betriebssystembibliotheken der Browser müssen installiert sein. Zum Aktualisieren des mitgelieferten Stands nach fachlicher Kontrolle `python -m importer --export lib/verified.json` ausführen. Der Export enthält keine Originaldateien.

Die Länderkarte ist ein statisches Derivat des [BKG-Datensatzes VG2500](https://daten.gdz.bkg.bund.de/produkte/vg/vg2500/2025/vg2500_12-31.utm32s.shape.zip) zum 31.12.2025. © [BKG](https://www.bkg.bund.de) (2026), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), [Datenquellen](https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf). Landesflächen extrahiert, Grenzen topologisch vereinfacht, in SVG-Pfade umgerechnet, beschriftet und nach Schuldenwerten eingefärbt. Reproduktion mit `pip install pyshp==3.2.0 shapely==2.2.0` und `python scripts/map.py`. Bei geänderter ZIP-Prüfsumme zuerst Stand, Lizenz und Geometrie prüfen.
