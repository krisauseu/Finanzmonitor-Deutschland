# Design- und Broadcast-Konzept

## Ziel und visuelle Identität

„Finanzmonitor Deutschland – Wohin fließt unser Geld?“ soll wie ein hochwertiger, eigenständiger Leitstand für öffentlichen Datenjournalismus aussehen, nicht wie eine Ansammlung unverbundener Standarddiagramme. Inspiration sind animierte Energiefluss-Darstellungen und die Aussagekraft statistischer Uhren. Keine visuell identische Kopie bestehender Dashboards.

- Ruhiger, präziser, visuell starker Stil; z. B. dunkler Modus mit dezenten Lichtströmen, klarer Typografie und großen gut lesbaren Ziffern.
- Bedeutungsgerechte, konsistente Farben (Einnahmen, Ausgaben, Finanzierungslücke, Teilsektoren); nicht ausschließlich Farbe als Unterscheidung.
- Informationen mit hoher Priorität prominent, wenige überflüssige Karten/Erklärungstexte.
- Animation als Hilfe zum Verständnis, nicht als falsche Dynamik oder Selbstzweck. Reduzierte Bewegung unterstützen, Kontrast, Tastaturbedienung und große Zielflächen berücksichtigen.
- Deutsche Sprache, EUR, deutsche Zahlen-/Datumsformate, Europe/Berlin; responsive interaktive Ansicht (Desktop, Tablet, Smartphone).

## 1. Herzstück: Geldkreislauf

Animation mit gleichmäßig bewegten Lichtpunkten durch proportionale Leitungen. Links Steuern, Sozialbeiträge, sonstige Einnahmen und ggf. Finanzierungslücke; Mitte konsolidierter Staat; rechts Ausgaben. Für die Designstudie siehe die tatsächlichen 2025er Zahlen in METHODIK.md. Ermögliche Drill-down (wo die Daten es tragen) oder Wechsel der Gruppierung: Sektoren Bund/Länder/Gemeinden/Sozialversicherung, Aufgabenbereiche (Bildung, Verteidigung, Verkehr, Gesundheit, Soziales etc.), ökonomische Arten. Keine behauptete direkte Zweckbindung, wenn diese nicht statistisch belegt ist.

Je nach Ansicht sichtbarer Betrag in EUR pro Sekunde, Minute, Stunde, Tag oder Bezugsperiode. Dezente Flussanimation und laufende Zähler, abgeleitet vom Periodendurchschnitt, nicht echter Transaktionsverkehr. Tooltips/Details mit Quelle, Berechnungsart und Datenstand.

## 2. Weitere Ansichten

- **Finanzuhren:** Steuereinnahmen, Staatsausgaben, Defizit, Zinsausgaben, Schuldenstand (mit klarer Kennzeichnung von Ist-Stichtag bzw. Schätzung), Beiträge/Renten.
- **Steuern:** Lohn- und Einkommensteuer, Umsatzsteuer, Unternehmenssteuern etc.; tatsächliche kassenmäßige Steuerarten und Verteilung auf Gebietskörperschaften. Quellenabdeckung kenntlich machen.
- **Sozialversicherung:** eigenes, konsistentes Sankey aus Finanzierungsquellen – Institutionen – Leistungsarten auf Basis BMAS und Fachstatistik. Beiträge, Zuschüsse, Rente, Gesundheit, Pflege, Arbeitslosenversicherung. Detailansichten nicht zur VGR-Gesamtsumme addieren.
- **Bundeshaushalt:** Soll/Entwurf/Ist, Ministerien, Aufgabenbereiche, Investitionen, Zinsen; historischer Vergleich und Haushaltsvollzug.
- **Deutschlandkarte:** Länder nach Pro-Kopf- oder absoluten Schulden/Finanzkraft (geeignete Geodaten und Lizenz verifizieren); vergleichbare Jahre und Abgrenzungen. Ggf. kommunale Vertiefung nur bei gesicherter Datenlage.
- **Größenvergleich:** je 100 EUR Staatsausgaben, pro Einwohner, pro Sekunde, Stunde, Tag. Vergleich verschiedener Ausgaben und ihrer Größenordnungen ohne sachlich irreführende Zweckbindung.
- **Zeitreise:** mehrjährige Entwicklung, nominal/real, BIP-Anteil, Vergleich kompatibler Serien; Kontext/Revisionen sauber ausweisen.

## 3. Broadcast-Modus (beschlossen)

Eigene vollflächige Route (z. B. /stream), 16:9 für OBS Browser Source oder Fensteraufnahme, idealerweise 1920 × 1080; kein Menü, kein Cursor bzw. keine Bedienelemente im Aufnahmebereich, kein Scrolling. Beträge und Quellenhinweise auch bei YouTube-Kompression lesbar. Eine außerhalb der Aufnahme erreichbare Konfiguration (falls sinnvoll) für Szenen, Laufzeit, Pause und reduzierte Bewegung.

Automatische Rotation in einem 12-Minuten-Zyklus:
| Dauer | Szene |
| --- | --- |
| 3 Minuten | Gesamtstaatlicher Geldkreislauf |
| 2 Minuten | Steuereinnahmen |
| 2 Minuten | Sozialversicherungssystem |
| 2 Minuten | Bundeshaushalt |
| 1 Minute | Schulden- und Zinsentwicklung |
| 2 Minuten | Historische Vergleiche / Größenverhältnisse |

Dauerhaft am unteren Rand ein ruhiger Ticker ausgewählter Zähler und jüngster amtlicher Veröffentlichungen mit Datum. Übergänge (z. B. dezentes Überblenden), ohne ruckelnde Layoutsprünge. Bei variierenden Aktualisierungsfrequenzen pro Szene konkreten Bezugszeitraum und Stand zeigen; Quellenfehler führen nicht zu leerer Anzeige. Kein künstlicher News-Ticker mit erfundenen Nachrichten.

Optional zusätzliche Deutschlandkarten-/Vergleichsszenen, wenn gute Daten und Zeitbudget es erlauben. Die Reihenfolge und Dauer möglichst konfigurierbar machen; obige Rotation als Default.

## 4. Bilder und Grafiken

Das verfügbare Bildmodell kann zur Auflockerung eigene redaktionelle Motive erstellen (z. B. stilisierte Infrastruktur, Stadt, Arbeit, Gesundheit, demografischer Kontext), dezente Hintergrundelemente, Szenenillustrationen oder ein Stream-Thumbnail. Nur gezielt einsetzen und nicht die Lesbarkeit/Faktenvisualisierung beeinträchtigen. Keine generierten Zahlen, Karten, Diagramme, Logos oder falschen amtlichen Dokumente als Datenquelle. Illustrationen als solche erkennbar, Herkunft/Nutzungsrechte dokumentieren; tatsächliche Diagramme programmatisch aus Daten rendern. Keine kopierten fremden UI-Assets.

## 5. Technische Orientierung und Tests

Next.js/React/TypeScript, Canvas/D3 oder sinnvollere wartbare Alternativen, SQLite/PocketBase, serverseitige Importe, Docker-Deployment, Zielserver feichti-app. Browser-seitige Animation und Rate vom Server (nicht pro Sekunde remote abfragen). Kein verpflichtendes spezielles Frontend-Framework für Visualisierungen, sofern eine bessere Lösung begründet ist.

- Autorisierte Server-/Deployment-Aktionen gesondert klären. Keine vorhandenen produktiven Dienste überschreiben; lokale/reproduzierbare Docker-Installation liefern.
- Automatisierte Berechnungs-/Importtests, responsive Sichtprüfung und 16:9-Screenshots.
- Rotation beschleunigt einmal komplett testen, kurzer normaler lokaler Lauf und ggf. OBS-Vorschau/Screenshot; prüfen auf Hänger, sinnlose Anfragen und sichtbare Layoutsprünge.
- **Kein stundenlanger Streamtest und kein echter öffentlicher Stream ohne gesonderten Auftrag.** Das Zeitbudget von vier Stunden ist Obergrenze, nicht Pflichtdauer.
