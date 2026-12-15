# Finanzmonitor Deutschland

**Wohin fließt unser Geld?**

Ein unabhängiges, datengetriebenes Visualisierungsprojekt für die öffentlichen Finanzen Deutschlands: Geldflüsse, Steuereinnahmen, Staatsausgaben, Sozialversicherungen, Verschuldung und historische Entwicklungen. Das Dashboard soll große Geldbeträge verständlich machen und eine eigenständige, animierte 16:9-Ansicht für OBS/YouTube anbieten.

## Projektvorbereitung (15.12.2026)

- [Datenquellen und Recherche](docs/DATENQUELLEN.md) – konkrete APIs, Tabellen, Downloads, Aktualisierung und Prüfstatus.
- [Datenmodell und Methodik](docs/METHODIK.md) – Konsolidierung, Einheiten, Berechnung, Revisionen, Beispielzahlen.
- [Design- und Broadcast-Konzept](docs/DESIGN-BROADCAST.md) – visueller Geldkreislauf, Ansichten, Rotation, Bedienung und Abnahme.
- [Arbeitsauftrag für Astra 6.3](docs/ASTRA-AUFTRAG.md) – kompakter Startprompt, maximal vier Stunden.

## Leitprinzipien

- Amtliche, kostenfrei zugängliche Quellen; politisch neutrale Darstellung.
- Gesichert veröffentlichte Daten und Hochrechnungen immer klar unterscheiden.
- Keine Doppelzählung von Geldflüssen zwischen öffentlichen Teilsektoren.
- Keine erfundenen Werte oder scheinbaren Echtzeittransaktionen.
- Reproduzierbare Datenimporte, nachvollziehbare Berechnungen, wartbarer Docker-Betrieb.
- Visuell anspruchsvoll, gut lesbar und eigenständig; keine Kopie eines bestehenden Dashboards.

## Technische Orientierung

Next.js / React / TypeScript, persistente SQLite-Datenhaltung oder PocketBase, automatisierte Datenimporte, Docker und Zielserver feichti-app. Konkrete Architekturentscheidungen sind der Implementierung überlassen. Noch keine Anwendung implementiert, keine Abrufe als tatsächlich getestet ausweisen, sofern sie nicht nachgewiesen sind.
