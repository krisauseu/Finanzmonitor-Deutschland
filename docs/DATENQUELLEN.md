# Datenquellen und Recherche

Diese Vorrecherche vom 15.12.2026 umfasst auch mögliche Erweiterungen. Welche Daten tatsächlich abgerufen und geprüft wurden, steht im [Import- und Abnahmeprotokoll](PRUEFUNG.md). Die laufende Anwendung führt die [Quellen mit Originaldateien und Prüfsummen](https://finmon.feichti.dev/quellen). Die nachstehenden GENESIS-Tabellen und Bundesbank-Reihen sind Recherchehinweise. Die produktive Fassung kommt ohne Zugangsdaten dafür aus.

## Priorität und Quellenstrategie

1. **Gesamtstaat (VGR / ESVG 2010):** Destatis und/oder Eurostat für konsistente Einnahmen, Ausgaben, Sektoren, Defizit und historische Daten. Eine Quelle pro Kennzahl als maßgeblich festlegen; andere Quellen zur Plausibilisierung.
2. **Steuern und Haushaltsvollzug:** Destatis Finanzstatistik und BMF-Monatsdaten; getrennt von VGR.
3. **Sozialversicherung:** BMAS Sozialbudget für Finanzierungs- und Leistungsströme, BMG/DRV/BA zur Vertiefung und Aktualisierung.
4. **Schulden:** separate Bestandsstatistik. Für europäische Vergleiche Maastricht-Definition wählen, für deutsche Gebietskörperschaften ggf. Finanzstatistik. Definitionen nicht mischen.
5. Weitere Daten (Bevölkerung, BIP, Preisindex) für verständliche Vergleiche. Keine zusätzliche kostenpflichtige Quelle erforderlich für den Kernumfang.

## 1. Destatis GENESIS-Online

- Datenbank: https://genesis.destatis.de/
- Offizielle Übersicht: https://www.destatis.de/DE/Service/OpenData/genesis-api-webservice-oberflaeche.html
- Webservice-Handbuch: https://genesis.destatis.de/datenbank/online/docs/GENESIS-Webservices_Introduction.pdf
- Offizielle POST-Beispiele (revidiert Juni 2026): https://genesis.destatis.de/datenbank/online/docs/20250505_python_post_logincheck_tablefile_cubefile.pdf
- Datenlizenz Deutschland – Namensnennung 2.0. GENESIS grundsätzlich kostenlos; für automatisierte Nutzung kostenlos registrieren und im Konto API-Token abrufen. Token serverseitig als Secret verwenden, nicht im Repository.
- REST/JSON: seit 30.06.2025 ausschließlich POST; Zugangsdaten im Header. CSV (Flat File) und XLSX als weitere Formate.
- Dokumentierte Basis-URL: `https://genesis.destatis.de/genesisWS/rest/2020/`. Methoden u.a. `helloworld/logincheck`, `data/tablefile`. Header gemäß offizieller Dokumentation: `username` = Token, `password` leer bei Token, `Content-Type: application/x-www-form-urlencoded`. Aktuelle Details gegen Doku prüfen.

### Relevante Datensätze

| ID | Inhalt / Nutzen | Berichtsfrequenz |
| --- | --- | --- |
| [71211-0005](https://genesis.destatis.de/datenbank/online/statistic/71211/table/71211-0005) | Steuereinnahmen nach Steuerarten vor der Steuerverteilung | Monat |
| [71211-0004](https://genesis.destatis.de/datenbank/online/statistic/71211/table/71211-0004) | Steuereinnahmen nach der Steuerverteilung | Quartal |
| [71211-0007](https://genesis.destatis.de/datenbank/online/statistic/71211/table/71211-0007) | Kalender-/saisonbereinigte ausgewählte Steuerarten | Monat |
| [71211-0103](https://genesis.destatis.de/datenbank/online/statistic/71211/table/71211-0103) | Steuerarten vor Verteilung je Bundesland | Quartal |
| [71211-0104](https://genesis.destatis.de/datenbank/online/statistic/71211/table/71211-0104) | Steuerarten nach Verteilung je Bundesland | Quartal |
| [71311-0001](https://genesis.destatis.de/datenbank/online/statistic/71311/table/71311-0001) | Schulden beim nichtöffentlichen Bereich nach Ebenen, Haushalten und Schuldenarten | Quartal |
| [71311-0004](https://genesis.destatis.de/datenbank/online/statistic/71311/table/71311-0004) | Schulden beim nichtöffentlichen Bereich je Einwohner nach Bundesland | Quartal |
| [71311-0005](https://genesis.destatis.de/datenbank/online/statistic/71311/table/71311-0005) | Schulden je Einwohner nach Land und Schuldenart | Quartal |
| [81000-0031](https://genesis.destatis.de/datenbank/online/statistic/81000/table/81000-0031) | VGR: Einnahmen, Ausgaben, Finanzierungssaldo Staat | Jahr |
| [81000-0032](https://genesis.destatis.de/datenbank/online/statistic/81000/table/81000-0032) | VGR: Einnahmen, Ausgaben, Finanzierungssaldo, original/bereinigt | Quartal |
| [81000-0040](https://genesis.destatis.de/datenbank/online/statistic/81000/table/81000-0040) | VGR: Einnahmen, Ausgaben und Saldo nach staatlichen Teilsektoren | Quartal |
| [81000-0411](https://genesis.destatis.de/datenbank/online/statistic/81000/table/81000-0411) | VGR: Staatsausgaben nach Teilsektoren und Aufgabenbereichen | Jahr |
| [71141](https://genesis.destatis.de/datenbank/online/statistic/71141/details) | Rechnungsergebnisse des öffentlichen Gesamthaushalts, Einnahmen/Ausgaben, Aufgabenbereiche, Finanzierungsvorgänge | Jahr |

Weitere offizielle Veröffentlichungen:
- [Einnahmen und Ausgaben des Staates (Defizitverfahren)](https://www.destatis.de/DE/Themen/Wirtschaft/Volkswirtschaftliche-Gesamtrechnungen-Inlandsprodukt/Tabellen/eu-stabilitaetspakt-defizit-staat.html) – veröffentlichte Referenz für das Beispiel 2025 in METHODIK.md, Stand 21.10.2026.
- [Kassenergebnisse des öffentlichen Gesamthaushalts](https://www.destatis.de/DE/Themen/Staat/Oeffentliche-Finanzen/Ausgaben-Einnahmen/Publikationen/_publikationen-innen-kassenergebnisse.html) – XLSX, vierteljährlich; Finanzstatistik, nicht VGR.
- [Vierteljährliche Schulden, 2. Quartal 2026](https://www.destatis.de/DE/Themen/Staat/Oeffentliche-Finanzen/Schulden-Finanzvermoegen/Publikationen/Downloads-Schulden/statistischer-bericht-vj-schulden-oeffentl-gesamthaushalt-2140520263225.html).

Monatsauflösung bedeutet nicht sofortige Veröffentlichung. Abdeckung der monatlichen Steuerdaten (insbesondere reine Gemeindesteuern) anhand Tabellenmetadaten verifizieren. Vor/nach Steuerverteilung sind alternative Perspektiven, keine addierbaren Reihen.

## 2. Bundesministerium der Finanzen (BMF)

- [Datenportal](https://www.bundesfinanzministerium.de/Datenportal/)
- [Nutzungshinweise und maschinenlesbare Formate](https://www.bundesfinanzministerium.de/Datenportal/Nutzungshinweise/nutzungshinweise.html)
- [Monatliche kassenmäßige Steuereinnahmen nach Steuerarten und Gebietskörperschaften seit 2013](https://www.bundesfinanzministerium.de/Content/DE/Standardartikel/Themen/Steuern/Steuerschaetzungen_und_Steuereinnahmen/1-kassenmaessige-steuereinnahmen-nach-steuerarten-und-gebietskoerperschaften.html)
- [U7 – Entwicklung Bundeshaushalt](https://www.bundesfinanzministerium.de/Datenportal/Daten/offene-daten/haushalt-oeffentliche-finanzen/U7-Entwicklung-des-Bundeshaushalts/U7-Entwicklung-des-Bundeshaushalts.html)
- [U8 – Bundesausgaben nach Aufgabenbereichen](https://www.bundesfinanzministerium.de/Datenportal/Daten/offene-daten/haushalt-oeffentliche-finanzen/U8-Entwicklung-der-Bundesaufgaben-nach-Aufgabenbereichen/U8-Entwicklung-der-Bundesaufgaben-nach-Aufgabenbereichen.html)
- [U9 – Bundesausgaben nach ökonomischen Arten](https://www.bundesfinanzministerium.de/Datenportal/Daten/offene-daten/haushalt-oeffentliche-finanzen/U9-Entwicklung-Ausgaben-nach-oekonomischen-Arten/U9-Entwicklung-der-Ausgaben-oekonomischen-Arten.html)
- [U10 – Einnahmen des Bundes](https://www.bundesfinanzministerium.de/Datenportal/Daten/offene-daten/haushalt-oeffentliche-finanzen/U10-Entwicklung-der-Einnahmen-des-Bundes/U10-Entwicklung-der-Einnahmen-des-Bundes.html)
- [Bundeshaushalt – Download-Portal](https://www.bundeshaushalt.de/DE/Download-Portal/download-portal.html) – CSV/XLSX/XML/PDF je nach Angebot, Haushaltspläne und historische Daten. Rechtlich maßgeblich sind die offiziellen Haushaltsdokumente; darauf hinweisen.
- [Bundeshaushalt Digital](https://www.bundeshaushalt.de/DE/Bundeshaushalt-digital/bundeshaushalt-digital.html) – Soll/Ist, Einnahmen/Ausgaben, Jahresvergleich.
- [Community-Dokumentation bundesAPI/bundeshaushalt-api](https://github.com/bundesAPI/bundeshaushalt-api) – interne JSON-Schnittstelle, Beispiel `https://bundeshaushalt.de/internalapi/budgetData?year=2021&account=expenses`. Kein garantierter öffentlicher API-Vertrag; nicht ungeprüft als Produktionsabhängigkeit einsetzen.

BMF-Datenportal bietet CSV/XLSX, teils XML, bei den genannten Monatsdatensätzen monatliche Aktualisierung. Automatisiert die jeweiligen offiziellen Download-Links ermitteln, Formate und Einheiten prüfen und Dateiversionen speichern. Vorhandene Zugangs-/Lizenzhinweise beachten (u.a. Datenlizenz Deutschland – Namensnennung 2.0). Monatliche Steuerdaten ohne reine Gemeindesteuern nicht als vollständiges Steueraufkommen bezeichnen. Unterjährige kumulative Werte nicht nochmals summieren. Bundeshaushalt ist nur der Bund, nicht der gesamte Staat. Soll/Entwurf/Ist strikt auseinanderhalten.

## 3. Eurostat

Öffentliche GET-API (JSON-stat 2.0):
- [API-Dokumentation](https://ec.europa.eu/eurostat/en/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics)
- [Webservices](https://ec.europa.eu/eurostat/data/web-services)
- [Query Builder](https://ec.europa.eu/eurostat/web/query-builder/)
- Basis `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/`. Beispielabfrage aus dokumentierter Struktur (noch nicht erfolgreich direkt getestet):

```bash
curl -fsSL 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_main?lang=DE&geo=DE&time=2025'
```

| Dataset | Inhalt | Frequenz |
| --- | --- | --- |
| [gov_10a_main](https://ec.europa.eu/eurostat/databrowser/product/page/gov_10a_main) | Gesamtstaatliche Einnahmen, Ausgaben, Hauptaggregate | Jahr |
| [gov_10q_ggnfa](https://ec.europa.eu/eurostat/cache/metadata/EN/gov_10q_ggnfa_esms.htm) | Quartalsweise Einnahmen, Ausgaben, Saldo und Teilsektoren | Quartal |
| [gov_10q_ggdebt](https://ec.europa.eu/eurostat/databrowser/product/page/GOV_10Q_GGDEBT) | Bruttoschulden des Staatssektors (Maastricht) | Quartal |
| [gov_10a_exp](https://ec.europa.eu/eurostat/cache/metadata/en/gov_10a_exp_esms.htm) | Staatsausgaben nach Funktionen (COFOG) und Transaktionen | Jahr |
| [gov_10a_taxag](https://ec.europa.eu/eurostat/databrowser/view/GOV_10A_TAXAG/default/table?lang=en) | Steuern und Sozialbeiträge | Jahr |

Für Gesamtstaat S.13, Teilsektoren S.1311 Bund/Zentralstaat, S.1312 Länder, S.1313 Gemeinden, S.1314 Sozialversicherung. Nationale Rechnungslegung ESVG 2010. Bei der Abfrage Filter für Einheiten (etwa Mio. EUR), Sektor, Saisonbereinigung, Zeitraum und Land überprüfen. JSON-stat korrekt multidimensional decodieren, Statusflags beachten. Eurostat stellt jeweils die aktuelle Version bereit; eigene Snapshots/Versionen sichern. COFOG und ökonomische Ausgabearten sind zwei Klassifikationen derselben Ausgaben, nicht addierbar.

## 4. Sozialbudget und Sozialversicherungen

### BMAS

[Sozialbudget 2025 mit Open-Data-CSV-Downloads](https://www.bmas.de/DE/Service/Publikationen/Broschueren/a230-26-sozialbudget-2025.html) und [Übersicht Sozialbericht/Sozialbudget](https://www.bmas.de/DE/Service/Statistiken-Open-Data/Sozialbericht-und-Sozialbudget/sozialbericht-und-sozialbudget.html).

Konkrete CSV-Tabellen im aktuellen Bericht (jährlich):
- Sozialleistungen insgesamt 1960–2025
- Sozialbudget insgesamt – Leistungen und Finanzierung 1992–2025
- Leistungen nach Institutionen 1992–2025
- Leistungen und Finanzierung nach Arten und Institutionen 2024/2025
- Leistungen nach Funktionen und Institutionen 2024/2025
- Finanzierung nach Quellen und Institutionen 2024/2025
- Leistungen nach Arten und Funktionen 2024/2025
- Finanzierung nach Arten und Quellen 2024/2025

**Besonders wichtig für ein echtes Sozialbudget-Sankey:** Die Tabellen Finanzierung nach Quellen und Institutionen bzw. Leistungen nach Funktionen und Institutionen bieten die Struktur für tatsächliche aggregierte Verbindungen, nicht nur frei konstruierte Verteilungen. Für 2025 enthält die BMAS-Matrix eine als Schätzung („s“) gekennzeichnete Summe von rund 1.431,0 Mrd. EUR Sozialleistungen nach BMAS-Abgrenzung, 32 % des BIP. Nicht als Summe der Sozialausgaben im staatlichen VGR-Sankey zusätzlich rechnen; Sozialbudget hat eigene Abgrenzung, teils private Leistungen.

### Weitere Fachquellen

| Quelle | Daten / Zugang | Frequenz |
| --- | --- | --- |
| [Deutsche Rentenversicherung – Rentenversicherung in Zahlen](https://www.deutsche-rentenversicherung.de/SharedDocs/Downloads/DE/Statistiken-und-Berichte/statistikpublikationen/rv_in_zahlen.html) | Beiträge, Bundeszuschüsse, Rentenausgaben, Finanzdaten, Statistikportal/Berichte. Maschinenlesbare Formate noch verifizieren; PDFs nicht als API ausgeben. | Jahr |
| [DRV – Rentenversicherung in Zeitreihen](https://www.deutsche-rentenversicherung.de/SharedDocs/Downloads/DE/Statistiken-und-Berichte/statistikpublikationen/rv_in_zeitreihen.html) | Historische Finanzdaten, Versicherten- und Rentenbestände. | Jahr |
| [BMG – Finanzergebnisse der GKV](https://www.bundesgesundheitsministerium.de/themen/krankenversicherung/zahlen-und-fakten-zur-krankenversicherung/finanzergebnisse) | Einnahmen, Leistungsausgaben, vorläufige Quartals- und endgültige Jahresergebnisse; PDF, ggf. maschinenlesbare Alternativen prüfen. | Quartal/Jahr |
| [BMG – Pflegeversicherung](https://www.bundesgesundheitsministerium.de/themen/pflege/pflegeversicherung-zahlen-und-fakten?limit=all) | Finanzentwicklung 1995–2025 auch als Excel; Versicherte/Leistungsempfänger. | Jahr |
| [BA – Einnahmen/Ausgaben](https://statistik.arbeitsagentur.de/DE/Navigation/Statistiken/Fachstatistiken/Einnahmen-Ausgaben/Einnahmen-Ausgaben-Nav.html) | Monatliche Abrechnung des BA-Haushalts SGB II und SGB III, Jahresrechnungen, Kostenträger. Formate/Verfügbarkeit prüfen. | Monat/Jahr |

DRV-Beispiel: Rentenausgaben 2025: 379,44 Mrd. EUR; rechnerisch ca. 12.032 EUR/Sekunde. DRV-Quelle: [Rentenversicherung in Zahlen 2026 (PDF)](https://www.deutsche-rentenversicherung.de/SharedDocs/Downloads/DE/Statistiken-und-Berichte/statistikpublikationen/rv_in_zahlen.pdf).

## 5. Bundesbank und ergänzende Daten

- [Bundesbank SDMX REST API](https://api.statistiken.bundesbank.de/) – SDMX-JSON/CSV/XML. [Dokumentation](https://statistiken.bundesbank.de/statistiken-en/help-991452?article=bundesbank-sdmx-web-service-api-991448); [Monatsbericht November 2026, öffentliche Finanzen](https://publikationen.bundesbank.de/caas/v1/media/1013166/referenceDoc/6fc158ef96f02adc23a93ec667b898f6#page=198). Erst passende Reihenkennungen ermitteln; gut für Plausibilisierung, Maastricht-Schulden und spätere finanzpolitische Zeitreihen.
- Bevölkerungsstand, BIP und Verbraucherpreisindex via Destatis/Eurostat; Datenreihen, Referenzzeitraum und Definition vor Einsatz verifizieren.
- [Bund der Steuerzahler – Schuldenuhr und Methodik](https://www.steuerzahler.de/aktion-position/staatsverschuldung/schuldenuhr/?L=0) als konzeptionelle Inspiration, nicht als Primärstatistik. Dessen Schuldentempo basiert u.a. auf geplanter Nettokreditaufnahme, ist keine Messung tatsächlicher Kredittransaktionen.

## 6. Abgrenzung und Importstatus

Amtliche Veröffentlichungsfrequenz und Datenverfügbarkeit sind unterschiedlich. Die App darf beim Start nicht fingieren, alle Schnittstellen getestet zu haben. API-/Dateiimporte anhand echter Antworten prüfen, bei fehlendem Token oder nicht verfügbarer Datei den Zustand transparent anzeigen und verifizierte Alternativquellen bevorzugen. PDF-Parsing nur wo sinnvoll und mit Validierung. Eine tägliche planmäßige Prüfung reicht als erste Betriebsstrategie; keine hochfrequenten Abrufe für Zähler.

Quellenlinks, Lizenz/Attribution, Herausgeber, Tabellen-ID, Datenstand, Bezugsperiode und Berechnung in der Anwendung sichtbar machen. Bei automatisierten Abfragen angemessene Timeouts, Retry/Backoff und Caching einsetzen. Keine Zugangsdaten im öffentlichen Repository.
