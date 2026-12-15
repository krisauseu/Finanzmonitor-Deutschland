# Daten und Abnahme vom 15.12.2026

**Ergebnis.** Auf `feichti-app` wurden 16 Datenimporte mit 26 Originaldateien und 17 weiteren Belegen für die Dateiauswahl erfolgreich durchgeführt. Alle 16 ließen sich aus der SQLite-Sicherung ohne Netzwerk reproduzieren. Die App zeigt den jeweils aktiven Stand im [Quellenverzeichnis](https://finmon.feichti.dev/quellen) und im [JSON-Export](https://finmon.feichti.dev/api/data). Die folgenden Angaben beziehen sich auf die Abnahme.

## Geprüfte Daten

Die erste Spalte führt zum Eintrag mit Link zum Herausgeber, aktiven Originaldateien, SHA-256 und Rechenweg. Geldwerte werden intern in Mio. € gespeichert. Davon abweichende Einheiten sind Personen, Euro pro Kopf und Indizes. Bei fehlendem expliziten Veröffentlichungsdatum wird der Abruf nicht als Ersatzdatum der Quelle ausgegeben.

| Import | Tatsächlich gelesen | Bezugszeitraum und Status | Kontrolle |
| --- | --- | --- | --- |
| [national](https://finmon.feichti.dev/quellen#national) | Eurostat `gov_10a_main`, JSON-stat | 1995–2025, Stand 21.10.2026 | DE, S.13 und vier Teilsektoren, TR − TE ≈ B.9, positive Bruttogrößen |
| [destatis](https://finmon.feichti.dev/quellen#destatis) | Destatis, HTML-Defizittabelle in Mrd. € | 2022–2025, Stand 21.10.2026 | 20 Vergleiche mit Eurostat, darunter D.2 + D.5 und D.61 |
| [quarterly](https://finmon.feichti.dev/quellen#quarterly) | Eurostat `gov_10q_ggnfa` | Q1 2020–Q2 2026, jüngster Wert vorläufig | Unbereinigt, S.13, Saldo je Quartal |
| [functions](https://finmon.feichti.dev/quellen#functions) | Eurostat `gov_10a_exp` | 2000–2024, jüngster Wert vorläufig | COFOG-Untergruppen, zehn Funktionen, Gesamtsumme aus derselben Tabelle |
| [economy](https://finmon.feichti.dev/quellen#economy) | Eurostat `nama_10_gdp` | 1995–2025, jüngster Wert vorläufig | B.1*g, laufende Preise und BIP-Deflator mit 2020 = 100 |
| [population](https://finmon.feichti.dev/quellen#population) | Eurostat `demo_pjan` | 1. Januar 1995–2025 | Einheit Personen, alle Altersgruppen und Geschlechter |
| [taxes](https://finmon.feichti.dev/quellen#taxes) | BMF, XLSX, Übersichten 1 und 2 | Oktober 2026, Kassen-Ist | 33 Steuerarten und 4 Empfänger, jeweils Monat, kumulierter Stand und Vorjahr. Reine Gemeindesteuern fehlen. Negative Kassenwerte bleiben erhalten. |
| [federal](https://finmon.feichti.dev/quellen#federal) | BMF, vier XLSX U7–U10 | Ist 2025, Soll 2026 und Januar–Oktober beider Jahre | Einheitlicher Monat, neun Aufgaben, Abgleich Ausgaben U8/U9 und gerundete U7 |
| [ministries](https://finmon.feichti.dev/quellen#ministries) | BMF, drei XML-Dateien aus dem Downloadportal | Ist 2025, Soll 2026, Regierungsentwurf 2027 | Kernhaushalt aus Ausgabetiteln, gesonderter Vergleich mit U8 für gleiches Jahr und gleiche Haushaltsart |
| [social](https://finmon.feichti.dev/quellen#social) | BMAS, sechs CSV-Matrizen III-1 bis III-3 | 2024 vorläufig, 2025 Schätzung, Stand Mai 2026 | Gleiche Revision, Quellen, Funktionen und Verrechnungen je Zweig. Für alle Zweige gilt die bereinigte Gesamtzeile. |
| [pension](https://finmon.feichti.dev/quellen#pension) | DRV, PDF „Rentenversicherung in Zahlen“, Faustdaten | Jahresergebnis 2025, Stand 25.06.2026 | Titel, Berichtsjahr, Einheit und Teilbeträge, darunter 379,44 Mrd. € Rentenausgaben |
| [health](https://finmon.feichti.dev/quellen#health) | BMG, XLSX KV45, Blatt Volumen | Q1–Q2 2026, vorläufig, kumuliert | Spalte BUND, Euro, Krankenkassen ohne Addition des Gesundheitsfonds |
| [care](https://finmon.feichti.dev/quellen#care) | BMG, XLSX Finanzentwicklung der sozialen Pflegeversicherung | Ist 2025 | Jahresüberschrift, Mrd. €, Leistungsausgaben und Beiträge |
| [labour](https://finmon.feichti.dev/quellen#labour) | BA, XLSX R906 III | Januar–November 2026, Verwaltungsdaten | Euro und Buchungsvorzeichen, Saldo des Beitragshaushalts SGB III |
| [debt](https://finmon.feichti.dev/quellen#debt) | Eurostat `gov_10q_ggdebt` | Q1 2000–Q2 2026, jüngster Bestand vorläufig | Konsolidierte Maastricht-Schulden GD ≈ F.2 + F.3 + F.4 |
| [states](https://finmon.feichti.dev/quellen#states) | Destatis, XLSX `71311-03` | 42 Quartalsenden ab März 2016 bis Juni 2026, vorläufig | Alle 16 Länder einschließlich Gemeinden, Summe der absoluten Werte und separate amtliche Pro-Kopf-Angaben |

Die sechs Eurostat-Adapter lesen JSON-stat 2.0 über die [Dissemination API](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_main?lang=DE&geo=DE&unit=MIO_EUR&sinceTimePeriod=1995). Dimensionsreihenfolge und Status kommen aus der Antwort. Fehlende Werte sind keine Nullen. Die übrigen Adapter folgen den aktuellen Downloads der Behördenseiten. Der BMF-Dateikatalog dient der Auswahl der XML-Dateien. Die DRV-Quelle ist ein PDF. Für GENESIS und Bundesbank ist kein laufender Import eingerichtet. Die gewählten Ersatz- und Primärquellen sind ohne Schlüssel verfügbar.

## Gegenprüfungen

1. **Gesamtstaat 2025.** Einnahmen 2.137.940 Mio. €, Ausgaben 2.270.044 Mio. €, Saldo −132.104 Mio. €. Die Differenz ist die Finanzierungslücke. Die auf 0,01 Mrd. € gerundeten Destatis-Angaben stimmen innerhalb von 5,1 Mio. € je Kontrollwert überein. Vor der Übernahme neuer Werte erfolgt der Quellenvergleich bei identischer Bezugsperiode und identischem Stand. `--verify` prüft sämtliche Kontrolljahre. Die Berechnung aus dem ungerundeten Jahreswert ergibt 71.983 €/s statt 71.982 €/s aus der Designstudie. [Rechenweg](METHODIK.md)
2. **Alternative Ausgabenansichten.** COFOG 2024 weist 2.139.717 Mio. € aus, die revidierte VGR-Hauptreihe 2.147.486 Mio. €. COFOG-Anteile verwenden ausschließlich die eigene Summe. Die App erklärt den abweichenden Stand beim Wechsel. Gegenseitige Transfers der Teilsektoren werden nicht zum konsolidierten Gesamtstaat addiert.
3. **Bund.** Die XML-Auswertung lässt Anlagen, 9x-Kapitel sowie Titelgruppen 59, 91 und 98 außen vor. Die Ist-Titel werden in Cent gelesen, die Soll-Titel in Tausend Euro. Beim Ist 2025 ergeben sich 493.278,123781 Mio. € gegenüber 493.278,123808 Mio. € in U8. Die Differenz von 27 € liegt innerhalb der Toleranz von 0,01 Mio. €. Das Soll 2026 stimmt mit 524.540,138 Mio. € überein. Der Regierungsentwurf 2027 bleibt separat ausgewiesen.
4. **Sozialversicherung 2025.** Die BMAS-Schätzung nennt 863.200 Mio. € Leistungen in der bereinigten Gesamtzeile. Die Summe der fünf Zweigzeilen wäre 918.206 Mio. € und würde gegenseitige Zahlungen einschließen. Finanzierungsquellen und Leistungsfunktionen bleiben getrennt. Auch Zuschüsse und Beiträge werden nicht ein zweites Mal hinzugerechnet.

## Technische Abnahme

| Prüfung | Beobachtung |
| --- | --- |
| Build und Abhängigkeiten | Docker-Build mit fixierten Basis-Images, TypeScript, Prettier, Ruff, `pip check` und `npm audit` erfolgreich. Beide Container nach Neuanlage mit vorhandenem Volume gesund. |
| Rechen- und Importtests | 14 TypeScript-Tests und 11 Python-Tests bestanden. Darunter Schaltjahre, Zeitumstellungen, Vorzeichen, Bandbreiten, JSON-stat, Quellenwechsel, HTTP 304, Datenintegrität, Transaktionsabbruch und Erholung. |
| Offline-Test | SQLite-Sicherung in einem Container mit `--network none` erneut geparst. Ein absichtlich fehlgeschlagener Eurostat-Abruf beließ Revision und erfolgreichen Abrufzeitpunkt unverändert. Genau eine Quelle erhielt einen Warnhinweis. |
| Web und Zugänglichkeit | Je 12 Seitentests in Chromium und WebKit, darunter 320, 390, 768, 1024 und 1440 Pixel, Tastatur, Vollbild, CSV, Filter, Regie, Warnungen und axe-core auf allen zehn Hauptansichten. Ein automatisierter Test ersetzt keine manuelle Prüfung mit Hilfstechnologien. |
| Broadcast | Vier Tests in Chromium. Normaler Kurzlauf mit bewegtem Ticker und laufenden Zählern ohne laufende Datenanfragen. Beschleunigter 720-Sekunden-Zyklus inklusive aller Sozialzweige, Mitternacht und Rücksprung. Feste Szene, reduzierte Bewegung, Ausfallhinweis und optionale Länderkarte. Geometrie in 1920 × 1080 und 1280 × 720 geprüft. |
| Bereitstellung | Beide autoritativen Nameserver liefern den A-Eintrag. Der aktive Host-Caddy hat ein gültiges Zertifikat bezogen. Die bisherigen Routen wurden vor und nach dem Reload auf gleiche Zuordnung und Reihenfolge geprüft. HTTP leitet auf HTTPS um. Unzulässige Schreibmethoden erhalten 405. |
| Öffentliche URL | Alle 13 Ansichten und API-Routen mit HTTP 200 geprüft. Sechs Browserprüfungen über HTTPS und separater externer Abruf der Startseite erfolgreich. Die [Datenprüfung](https://finmon.feichti.dev/api/health) meldete 16 Quellen ohne Warnung. |

## Hinweise für den weiteren Betrieb

- Das Projekt enthält keine persönlichen Betreiberangaben. Für die Fußzeile können eigene öffentliche URLs zu Impressum und Datenschutz per [Konfiguration](BETRIEB.md) hinterlegt werden. Eine rechtliche Prüfung ist nicht Teil dieser technischen Abnahme.
- Die Importe laufen täglich. Die Fristlogik ist getestet. Es wurde kein Tageswechsel des produktiven Importdienstes abgewartet. Die Behörden können Tabellen, Kataloge und PDF-Layouts ändern. In diesem Fall Warnung prüfen, Adapter und Test anpassen und den betroffenen Import erneut ausführen.
- Die OBS-Browserquelle wurde im Browser geprüft. Kein realer öffentlicher Stream, keine Videoübertragung und kein Langzeittest. Die Weitergabe als Video erfordert die passenden Quellenangaben des Betreibers.
- Quellen und Nutzungsbedingungen sind im [Datenverzeichnis](https://finmon.feichti.dev/quellen) verlinkt. Die Anwendung verwendet eigene Darstellungen und ausgewählte Zahlen. Für die Originalwerke gelten die jeweiligen Bedingungen der Herausgeber. Die BKG-Kartenbearbeitung ist im [Betriebshandbuch](BETRIEB.md) nachgewiesen. Es wurden keine KI-generierten Diagramme oder Drittanbieter-Tracker eingebunden.
