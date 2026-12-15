# Datenmodell und Methodik

## 1. Grundsatz: einheitliche Abgrenzungen

Einnahmen und Ausgaben des gesamten Staatssektors (ESVG 2010/S.13) sind nicht gleich dem Bundeshaushalt. Der Gesamtstaat umfasst Bund, Länder, Gemeinden und Sozialversicherung. Innerstaatliche Transfers sind für die Gesamtansicht konsolidiert; zwischen Teilsektoren können sie sinnvoll separat dargestellt werden. Kein Addieren von konsolidierten Gesamtwerten mit Detailwerten oder mehrfach gezählten Transfers. Ein Zuschuss des Bundes an die Rentenversicherung ist dort Einnahme und beim Bund Ausgabe, aber nicht zusätzlich Staatseinnahme im konsolidierten Kreislauf.

Steuerstatistik (kassenmäßig), VGR (periodengerecht), Sozialbudget (eigene Abgrenzung), Haushaltspläne (Soll) und Schuldenstatistik (Bestand) dürfen nicht zu scheinbar konsistenten Gesamtsummen vermischt werden. Bei Quellenwechseln prüfen, ob Kategorie, Zeitraum, Sektor, Einheit und Methodik übereinstimmen.

Ausgaben nach ökonomischer Art (Personal, Vorleistungen, Sozialleistungen usw.) und nach Funktion (Bildung, Verteidigung, Verkehr usw.) sind **alternative Gruppierungen** derselben Gelder. Eine Umschaltung ist sinnvoll, eine Addition nicht.

## 2. Datenspeicherung / Vorschlag

Technische Umsetzung flexibel (SQLite oder PocketBase). Sinnvolle Felder:

- Datenquelle, Quell-URL, Datensatzkennung und Serienkennung
- Originaleinheit, normalisierte Einheit/Währung, Originalwert
- Bezugsperiode (Start/Ende), Frequenz, geografische und institutionelle Abgrenzung
- Kategorie/Klassifikation, Sektor, Konsolidierungsstatus und Messkonzept
- Status: amtlicher Ist-Wert / vorläufig / Soll / Prognose / berechnet; Statusflags und Hinweise
- Veröffentlichungs-/Revisionsdatum, Abrufzeit, Quell-Snapshot/Hash
- Herkunft einer abgeleiteten Kennzahl, Formel, Referenzperiode, verwendete Datenrevision
- Letzter erfolgreicher Import, Fehlerstatus und Wiederholungsversuche pro Quelle

Importe idempotent gestalten, Rohdateien oder reproduzierbare Snapshots erhalten, Revisionshistorie nicht still überschreiben. Zahlen der API nicht anhand von Arraypositionen oder übersetzten Labels erraten; Metadaten/Dimensionen und Einheiten auswerten. Perioden, Vollständigkeit und Wertebereiche prüfen. Fehlende Werte sind nicht Null. Bei Importfehlern letzte gültige Daten verwenden, ihren Stand sichtbar machen.

## 3. Zähler und Umrechnungen

Öffentliche Statistiken sind keine Transaktionsfeeds. Animierte Zähler sind **rechnerische Durchschnittswerte/Hochrechnungen**, auch wenn sie sekündlich aktualisiert werden.

Für abgeschlossene Bezugsperiode:
- EUR pro Sekunde = Periodenbetrag in EUR / tatsächliche Anzahl Sekunden dieser Periode (Schaltjahre berücksichtigen).
- EUR pro Minute / Stunde / Tag = Rate × 60 / 3.600 / 86.400.
- Betrag seit Tages- oder Streambeginn = Rate × tatsächlich verstrichene Sekunden. Anzeige „rechnerisch“, kein amtlicher Tages-Ist-Wert.
- Je 100 EUR einer Gesamtgröße = Teilbetrag / zugehörige Gesamtsumme × 100.
- Je Einwohner = Betrag / Bevölkerungsstand derselben oder ausdrücklich angegebenen Referenzperiode.
- Zeitraum- und Inflationsvergleich: nominal/real klar trennen, passenden Deflator und Basisjahr angeben.

Für laufende Uhren bevorzugt letzter abgeschlossener Jahreszeitraum oder rollierende vier Quartale/12 Monate derselben Serie. Alternativ letzte Monatsrate, klar bezeichnet. Starke saisonale Effekte nicht als tatsächliche Momentanänderung darstellen. Historische und laufende Schätzungen getrennt; nach einer Datenrevision sichtbarer Standwechsel. Keine künstliche Zufallsschwankung.

Schulden sind ein Bestand zu einem Stichtag. Änderung des Stands sowie Finanzierungssaldo sind verschiedene Konzepte. Eine Schuldenuhr nur vom zuletzt veröffentlichten Bestand mit ausdrücklich ausgewählter Schätzrate fortschreiben (z. B. beobachtete Veränderung über mehrere Quartale), klar als geschätzten Wert kennzeichnen. Plan-Neuverschuldung nicht mit real beobachtetem Schuldenzuwachs oder VGR-Defizit gleichsetzen. Schuldenstände können auch sinken. Kein doppeltes Hochzählen aus Bestands- und Defizitdaten.

## 4. Verifizierte Referenzwerte für 2025 (Designstudie, nicht aktuelle Live-Daten)

Quelle: [Destatis – Einnahmen und Ausgaben des Staates in der Abgrenzung für das Defizitverfahren](https://www.destatis.de/DE/Themen/Wirtschaft/Volkswirtschaftliche-Gesamtrechnungen-Inlandsprodukt/Tabellen/eu-stabilitaetspakt-defizit-staat.html), Datenstand 21.10.2026, Notifikation vor 01.10.2026. Alle Beträge in Mrd. EUR, nominal; späterer Revisionsstand möglich.

| Kennzahl | Betrag 2025 (Mrd. EUR) | Rechnerisch EUR/s (gerundet) |
| --- | ---: | ---: |
| Staatseinnahmen | 2.137,94 | 67.794 |
| Steuern | 1.031,55 | 32.710 |
| Sozialbeiträge | 823,07 | 26.099 |
| Andere Einnahmen (Rest) | 283,32 | 8.984 |
| Staatsausgaben | 2.270,04 | 71.982 |
| Monetäre Sozialleistungen | 746,95 | 23.686 |
| Soziale Sachleistungen | 418,58 | 13.273 |
| Arbeitnehmerentgelt | 383,77 | 12.169 |
| Vorleistungen (Waren/Dienstleistungen) | 288,46 | 9.147 |
| Bruttoinvestitionen | 156,09 | 4.950 |
| Sonstige Ausgaben netto (Rest) | 276,19 | 8.758 |
| Finanzierungssaldo | −132,10 | −4.189 |

Berechnung: Jahresbetrag × 1.000.000.000 / 31.536.000 Sekunden (365 Tage). Einzelwerte separat gerundet; Summen können rundungsbedingt geringfügig abweichen. Restbeträge durch Subtraktion berechnet. Das Defizit ist in einer Gesamtflussgrafik eine visualisierte Finanzierungslücke (132,10 Mrd. EUR), keine gemessene Kreditaufnahme.

Bei Darstellung je 100 EUR Staatsausgaben ergeben sich gerundet 32,90 EUR monetäre Sozialleistungen, 18,44 EUR soziale Sachleistungen, 16,91 EUR Arbeitnehmerentgelt, 12,71 EUR Vorleistungen, 6,88 EUR Bruttoinvestitionen, 12,17 EUR sonstige Nettoausgaben. Die tatsächliche Summe beträgt 100 EUR, kleine Rundungsabweichungen möglich. Interpretation: Ausgabenstruktur, keine Zweckbindung einzelner Steuereuros.

Weitere historische Referenzwerte (gleiche Quelle, Mrd. EUR):
| Jahr | Einnahmen | Ausgaben | Saldo |
|---|---:|---:|---:|
| 2022 | 1.864,13 | 1.938,42 | −74,30 |
| 2023 | 1.934,91 | 2.029,89 | −94,99 |
| 2024 | 2.028,34 | 2.147,49 | −119,15 |
| 2025 | 2.137,94 | 2.270,04 | −132,10 |

Beispieldaten nur als nachvollziehbare Design- und Testreferenz verwenden, nicht als fiktiven aktuellen Datenstand.

## 5. Aussagekraft der Flussgrafik

Ein Sankey aus Gesamteinnahmen und Ausgaben zeigt, wie sich die konsolidierten Aggregate zusammensetzen. Ein Pfad von einer bestimmten Steuer zu einer bestimmten Leistung ist nur zulässig, wenn eine tatsächliche Zweckbindung oder eine belegte institutionelle Verbindung vorliegt. Ansonsten über einen gemeinsamen Knoten führen und keine erfundene direkte Zuordnung zeigen. Eine Finanzierungslücke unterscheidbar visualisieren; bei Überschuss entsprechend umgekehrt. Sozialbudget-Knoten für echte aggregierte Zuordnungen anhand der BMAS-Matrizen aufbauen.

Linienbreite proportional zum Betrag bei einheitlichem Maßstab pro Grafik, nicht nach Belieben für dramatischere Wirkung. Kleine Ströme ggf. gruppieren, nicht künstlich aufblasen. Negative Nettogrößen separat, statt ungültiger negativer Linienbreiten. Alle alternativen Kategorien sind eindeutig zu kennzeichnen.

## 6. Prüfungen / Abnahme

- Echte Abrufe und Parser gegen ausgewählte amtliche Datensätze prüfen; Rohdaten, Quellenstand und Beträge nachprüfbar.
- Summenabgleich / Rundungstoleranzen, keine doppelte Erfassung von Transfers.
- Unit-Tests für Periodensekunden, Schaltjahr, Vorzeichen, Skalierung, Null/fehlende Werte, Revisionen und Quellenwechsel.
- Darstellung konsistent zwischen Jahreswerten, Raten und Vergleichsansichten.
- Bei Offline-Quelle letzter verifizierter Stand und klarer Hinweis; niemals Dummy-Daten als echt ausgeben.
- Daten- und Methodenhinweise in allen Ansichten einschließlich Stream lesbar zugänglich.
