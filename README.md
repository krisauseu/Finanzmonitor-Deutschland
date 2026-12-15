# Finanzmonitor Deutschland – Wohin fließt unser Geld?

[Zum Finanzmonitor](https://finmon.feichti.dev) · [Quellen und Methodik](https://finmon.feichti.dev/quellen) · [OBS-Studio](https://finmon.feichti.dev/studio) · [16:9-Browserquelle](https://finmon.feichti.dev/stream)

Wie viel gibt der Staat rechnerisch in einer Sekunde aus? Der Finanzmonitor zeigt, woraus sich die Einnahmen zusammensetzen, welche Ausgaben ihnen gegenüberstehen und wie sich die Größen seit 1995 verändert haben. Alle Bänder einer Grafik verwenden denselben Geldmaßstab. Der gemeinsame Knoten lässt offen, welche Einnahme eine bestimmte Ausgabe finanziert.

- Der **Geldkreislauf** wechselt zwischen Sekunde, Minute, Stunde, Tag und Jahr. Ein Klick auf eine Position öffnet Rechenweg, Jahreswert und Quelle. Die Finanzuhren zeigen Hochrechnungen ab Berliner Mitternacht oder seit dem Aufruf.
- **Steuern, Ausgaben, Bund und Soziales** trennen Kassenwerte, Volkswirtschaftliche Gesamtrechnungen, Haushaltspläne und Sozialbudget. Zur Einordnung gibt es Größenvergleiche je 100 Euro und je Einwohner.
- **Schulden, Länder und Zeitreise** zeigen Stichtage, alle 16 Länder einschließlich ihrer Gemeinden und Jahresreihen für den Gesamtstaat und die vier Teilsektoren. Die Zeitreise bietet nominale Beträge, Preise von 2020 und BIP-Anteile.
- **Quellen** enthalten Bezugsperiode, Revisionsstand, letzten erfolgreichen Abruf, Originaldateien und SHA-256-Prüfsummen. [JSON-Daten](https://finmon.feichti.dev/api/data) und CSV-Tabellen ermöglichen eigene Auswertungen.

## Schnellstart

Vorausgesetzt sind Docker Engine, aktuelles Docker Compose v2 oder höher und ausgehendes HTTPS für die Importe. Der Betrieb benötigt keine API-Schlüssel.

```sh
docker compose up -d --build --wait --wait-timeout 240
curl -fsS http://127.0.0.1:3180/api/health
docker compose exec -T importer python -m importer --verify
```

Die [lokale Webansicht](http://127.0.0.1:3180) läuft auf dem Loopback-Interface. Nach dem Erstimport sollte die Datenprüfung `"status":"ok"` melden. Bei einer Störung bleibt je Quelle die zuletzt geprüfte Revision mit Hinweis sichtbar. Für den ersten Start liegt ein verifizierter, normalisierter Datenstand im Repository.

## Broadcast

In OBS eine Browserquelle mit `https://finmon.feichti.dev/stream` anlegen. Bildgröße 1920 × 1080, empfohlen 30 Bilder/s. Die Rotation umfasst Geldkreislauf, Steuern, Sozialversicherung, Bund, Schulden und Zeitreise in zwölf Minuten. Zähler und datierter Ticker bleiben bei jedem Szenenwechsel sichtbar. Die [Regie](https://finmon.feichti.dev/studio) erzeugt eine passende URL für andere Zeiten, Reihenfolge, die optionale Länderkarte oder eine feste Szene. Der Finanzmonitor selbst überträgt kein Video.

## Aufbau und Dokumentation

Next.js, React und TypeScript rendern die Oberfläche und die SVG-Grafiken. Der Python-Importer liest 16 amtliche Datenangebote und Verwaltungsquellen, prüft sie und speichert Rohbelege und Revisionen in SQLite. Nur er hat Schreibzugriff. Die Webanwendung liest das Volume schreibgeschützt. Caddy auf dem Host übernimmt HTTPS.

- [Betrieb, Entwicklung, Tests und Wiederherstellung](docs/BETRIEB.md)
- [Geprüfte Importe, Abnahme und offene Punkte](docs/PRUEFUNG.md)
- [Methodik und Zahlenbeispiel](docs/METHODIK.md)
- [Ursprüngliche Quellenrecherche](docs/DATENQUELLEN.md)
- [Design- und Broadcast-Konzept](docs/DESIGN-BROADCAST.md)
- [Ursprünglicher Auftrag](docs/ASTRA-AUFTRAG.md)
