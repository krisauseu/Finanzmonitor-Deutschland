# Finanzmonitor als H.264-Stream

Stand 15. Dezember 2026 · Pfad `/opt/finmon-stream` · Ubuntu 26.04, x86-64, systemd 259, cgroup v2.

Diese optionale Komponente erzeugt aus dem [Broadcast-Modus](https://finmon.feichti.dev/stream) einen Videostream mit 1920 × 1080 Pixeln, 30 Bildern/s und rund 6.800 kbit/s. Sie läuft als eigener systemd-Dienst. Ein Checkout oder ein Build der Webanwendung startet keinen Stream.

- [Installation und Aktualisierung](#installation-und-aktualisierung) beschreibt den Aufbau aus diesem Verzeichnis.
- [Bedienung](#bedienung) erklärt Einzelbild, [Benchmark](#benchmark), Dauerausgabe und Abschaltung.
- [Protokolle und Nachprüfung](#protokolle-und-nachprüfung) beschreibt die Auswertung einer Messung.
- Die Webanwendung und den lokalen HTTPS-Zugang beschreibt die [Betriebsanleitung des Finanzmonitors](../docs/BETRIEB.md).

| Pfad | Aufgabe |
| --- | --- |
| [app/](app/) | Chromium und Xvfb steuern, H.264 kodieren, lokal empfangen und Ressourcen überwachen |
| [conf/](conf/) | systemd-Vorlage und Ausnahme vom Zeitlimit für den lokalen Dauerbetrieb |
| [bin/build-runtime](bin/build-runtime) | Isolierte Laufzeit aus signierten Debian-Paketquellen aufbauen |
| [bin/measure.py](bin/measure.py) und [bin/check.py](bin/check.py) | Normalbetrieb und Streaming messen, Schutzabschaltung mit simulierten Lastwerten prüfen |
| [bin/verify](bin/verify) und [proof/](proof/) | Empfangene Bilder dekodieren, Zeitstempel prüfen und Messdaten auswerten |
| [packages.sha256](packages.sha256) | Prüfsummen der 334 Debian-Pakete des getesteten Builds |

## Signalweg und sichere Voreinstellung

Chromium lädt `https://finmon.feichti.dev/stream` über den lokalen Caddy mit dem originalen Hostnamen, HTTPS und normaler Zertifikatsprüfung. Nur das private Dateisystem löst diesen Namen auf 127.0.0.1 auf. Die systemd-Unit erlaubt nur IPv4-Loopback. Keine globalen DNS-, Firewall-, Proxy- oder App-Änderungen. Kein OBS, Fenstermanager oder Desktop, kein Streamschlüssel und kein öffentlicher Empfänger. Die Vorlage enthält kein Autostartziel. Alle Instanzen sind manuell, ohne automatischen Neustart.

* Chromium 156.0.8078.149 läuft mit Sandbox und frischem Profil. DevTools kommuniziert über anonyme Pipes. Xvfb nutzt den privaten X-Server `:187` mit Xauthority und ohne TCP-Listener, Mauszeiger oder Bildschirmschoner. Der Kiosk zieht auf diesem System am Rand je einen Pixel ab. Deshalb ist die virtuelle Fläche 1921 × 1081, die tatsächlich vor dem Start geprüfte Inhaltsfläche exakt 1920 × 1080 ab (0,0) bei Pixelfaktor 1. FFmpeg nimmt nur diese Fläche auf. Bei einer abweichenden Größe startet keine Ausgabe.
* Ein rein lokaler CSS-Hinweis (`will-change: transform` für `.stage .hub`) trennt den statischen Mittelpunkt der Grafik beim Zeichnen. Keine Änderung an Anwendung, Daten, Animationsdauer oder Reihenfolge. Die normale Runde enthält Geldkreislauf 180 s, Steuern 120 s, Sozialversicherung 120 s mit sechs Ansichten, Bund 120 s, Schulden 60 s und Zeitreise 120 s. Bei zehn Minuten ist die zwölfminütige Runde noch nicht vollständig abgespielt.
* FFmpeg 7.1.6 holt per `x11grab` 30 Bilder/s. `libx264` nutzt zwei Threads, `ultrafast`, `zerolatency`, 4:2:0, BT.709, zwei Sekunden GOP, keine B-Frames. 6.795 kbit/s H.264 plus FLV-Rahmen ergeben ungefähr 6.800 kbit/s am TCP-Empfänger. CBR mit VBV und Fülldaten hält auch bei ruhigen Grafiken die Rate. Es gibt keine Tonspur. Bei späterem Audioeinsatz ist die Videorate um die Audio- und zusätzliche Containerbitrate zu verringern.
* Der Testempfänger zählt alle FLV-Bytes und AVC-Bilder direkt im TCP-Datenstrom. Das zeitlich begrenzte Testprofil bindet nur an einen zufälligen Port auf 127.0.0.1 und akzeptiert genau eine Verbindung. Die abgesicherte Dauerausgabe sendet ausschließlich an einen zuvor gestarteten lokalen Abnehmer auf Port 16081. Sie erzeugt keine dauerhafte Videoaufzeichnung.

## Ergebnis auf diesem Server

Der reguläre Lauf vom 15.12.2026 begann nach 120 s normalem Produktivbetrieb. Der Empfang lief von 17:53:07,438 bis 18:03:07,438 UTC. FFmpeg lieferte 18.000 H.264-Bilder in 600,000 s, der Empfänger zählte 511.091.658 FLV-Bytes. Alle Bilder ließen sich dekodieren. Im zeitlichen Mittel waren 40,93 % der gesamten Host-CPU aktiv, der höchste Sekundenwert lag bei 68,62 %. Die Streaming-Gruppe belegte im Mittel 371 MiB, ihre höchste cgroup-Belegung betrug 437 MiB. Die reguläre Website blieb unverändert.

Am lokalen Empfänger kamen im Mittel 6.814,6 kbit/s an. FFmpeg hat bei 30,00 Bildern/s und einfacher Echtzeitgeschwindigkeit kein Bild verworfen oder dupliziert. Ein externer Upload und ein kompletter Tageszyklus wurden nicht getestet. Vor unbeaufsichtigtem Betrieb sind ein längerer Test unter typischer Spitzenlast, Alarmierung und eine kontrollierte Wiederanlaufstrategie sinnvoll. Die Schutzabschaltung muss Vorrang behalten.

## Bedienung

Die folgenden Befehle gelten auf `feichti-app` mit Root-Rechten. Ein Absturz, ein kritischer Messwert oder ein Verbindungsabbruch beendet die Pipeline. Ein abstrakter Unix-Socket verhindert parallele Instanzen.

```sh
# Aktueller Status und Protokoll
systemctl show finmon-stream@test.service -p ActiveState -p Result -p Restart
journalctl -u finmon-stream@test.service --no-pager -n 35

# Einzelbild und Browserprüfung, ohne Streaming
systemctl start --wait finmon-stream@probe.service
ls -lh /var/lib/finmon-cast-probe/screen.png

# Messskript und Abbruchlogik prüfen, ohne Streaming
/opt/finmon-stream/bin/measure.py --selfcheck
python3 -B /opt/finmon-stream/bin/check.py
```

### Benchmark

Der folgende Befehl startet den vollständigen Messlauf mit einem lokalen Empfänger. Eine Messung dauert einschließlich der Vergleichsphase und des Browserstarts gut zwölf Minuten.

```sh
systemd-run --unit=finmon-cast-measure --wait --collect --pipe \
  -p CPUQuota=50% -p Nice=3 -p IOWeight=25 -p MemoryMax=256M \
  -p TasksMax=64 -p RuntimeMaxSec=810s -p TimeoutStopSec=15s -p UMask=0077 \
  /opt/finmon-stream/bin/measure.py --measure
```

Zur manuellen Notabschaltung auch während der Vergleichsmessung in einem zweiten Terminal ausführen.

```sh
systemctl stop finmon-cast-measure.service
systemctl stop finmon-stream@test.service finmon-stream@probe.service finmon-stream@local.service
```

Die temporäre Messeinheit existiert nur während des Messlaufs. Wenn sie schon abgebaut ist, kann der erste Stop-Befehl „Unit not loaded“ melden. Der zweite Befehl stoppt die Streaming-Instanzen. Der Messlauf umfasst 120 Sekunden normalen Produktivbetrieb, dann den Browserstart außerhalb der Messfenster und 600 Sekunden ab dem ersten empfangenen AVC-Bild. Ein direkter Start von `@test` ohne Messskript hätte keine dokumentierte Vergleichsphase.

### Optionaler kontinuierlicher Betrieb ausschließlich lokal

Ein privater Empfänger muss zuerst auf `127.0.0.1:16081` lauschen und FLV über TCP lesen. Beispiel auf demselben Server, mit der lokal aufgebauten Laufzeit und ohne Dateiausgabe, für einen internen Funktionstest im Vordergrund. Der Dienst erzeugt bei dieser Variante keine zusätzliche Last durch die Testaufzeichnung. Keine Adresse auf `0.0.0.0` binden.

```sh
# Terminal 1, nur als Beispiel für einen lokalen Abnehmer ohne Speicherung
systemd-run --unit=finmon-local-sink --wait --pipe --collect \
  -p RootDirectory=/opt/finmon-stream/rootfs -p MountAPIVFS=yes \
  -p DynamicUser=yes -p PrivateDevices=yes -p NoNewPrivileges=yes \
  -p ProtectSystem=strict -p IPAddressDeny=any -p IPAddressAllow=127.0.0.1/32 \
  -p CPUQuota=40% -p MemoryMax=192M -p Nice=10 \
  /usr/bin/ffmpeg -hide_banner -nostdin -loglevel warning \
  -listen 1 -i tcp://127.0.0.1:16081 -map 0:v:0 -c:v copy -f null -

# Terminal 2, erst nach dem lokalen Abnehmer starten
systemctl start finmon-stream@local.service
journalctl -u finmon-stream@local.service -f
# Zum Beenden
systemctl stop finmon-stream@local.service
# Falls der Beispielabnehmer noch auf eine Verbindung wartet
systemctl stop finmon-local-sink.service
```

Für eine echte Weiterverarbeitung ersetzt ein dafür freigegebener lokaler Dienst den Beispielabnehmer. Die Auslieferung an externe Ziele erfordert eine getrennte Freigabe und einen separaten Uplink-Test. Es ist kein externer Dienst hinterlegt. `@local` besitzt keine Zehnminutenbegrenzung und wurde bei der Messung nicht aktiviert.

## Abschaltung und Isolation

Die Unit läuft unter der dynamischen Kennung `finmoncast`, außerhalb der Anwendungscontainer. Die Laufzeit ist schreibgeschützt. Profil und Anzeige sind temporär, die Messdaten liegen privat. Profil und globale Systemrichtlinien für AppArmor bleiben unverändert. Kein `--no-sandbox`. Der Dienst kann keine Verbindung zu externen IP-Adressen herstellen. Ein Zugriff auf den lokalen Webserver ist für die Quelle erforderlich.

| Vorkehrung | Wert und Reaktion |
|---|---|
| CPU | 245 % eines Kerns, also höchstens 2,45 von 4 vCPUs im Periodenmittel. Periode 20 ms, CPUWeight 12, Nice +8, IOWeight 15. |
| Arbeitsspeicher | MemoryHigh 1.400 MiB, MemoryMax 1.700 MiB, kein Swap für die Unit, maximal 192 Tasks einschließlich Threads. |
| Startverweigerung | Weniger als 2.560 MiB verfügbar, Load 1 über 3,6, Speicher-PSI full avg10 ab 1 % oder weniger als 6 GiB frei. Zusätzlich prüft das Messskript die letzten 15 Sekunden der Vergleichsphase und die Anwendung. |
| Sofortiger Stopp | Unter 1.536 MiB verfügbarem RAM, unter 5 GiB freiem Speicherplatz oder bei Speichernot. Die Betriebsgrenzen gelten auch bei manuellem Start. |
| CPU-Schutz | Gesamtzeit außerhalb Idle einschließlich Steal und I/O-Wait ab 98 % für 3 s oder ab 92 % für 5 s. Steal ab 15 % für 5 s. Load 1 ab 6 für 15 s. |
| Druck auf Ressourcen | PSI avg10 für Speicher full ab 2 % bei zwei Messungen, I/O full ab 15 % bei drei oder CPU some ab 65 % bei fünf. Prüfung ungefähr einmal pro Sekunde. |
| Ausgabe und Dienste | Keine Encoderfortschritte für 9 s, gestoppter Ticker, eingefrorene Uhr, fehlende Bühne oder Warnung über mehrere Prüfpunkte beenden die Ausgabe. Die Messung prüft die lokale HTTPS-API alle 15 s und stoppt nach zwei Fehlern oder Antworten über 1.500 ms in Folge. Caddy, Docker und drei PocketBase-Dienste werden ebenfalls kontrolliert. |
| Unabhängige Zeitgrenzen | 18.000 Bilder und 600 s in FFmpeg, 600 s beim Empfänger ab Bild 1. 635 s Laufzeitgrenze für die ganze Test-Unit inklusive Browserstart. Keine automatische Wiederaufnahme. |

Die Messung verwendet `/proc/stat` mit den ersten acht Zählern ohne doppelte Gastzeit. CPU aktiv ist User + Nice + System + IRQ + SoftIRQ. Steal, I/O-Wait und Idle sind getrennt. Steal ist in Linux pro logischer CPU verfügbar, keinem einzelnen Prozess zurechenbar. Für PIDs gelten Differenzen von User- und Systemzeit nach PID und Startzeit, 100 % entsprechen einer vCPU. Prozesse, die komplett zwischen zwei Sekundenmessungen leben, können in der PID-Liste fehlen. Die cgroup erfasst alle zugehörigen Threads. RSS enthält gemeinsam verwendete Seiten mehrfach. Für den Host gilt MemTotal − MemAvailable, für die Unit `memory.current` einschließlich Cache. Die Empfängeraufzeichnung wird in Blöcken aus dem Dateicache freigegeben.

## Protokolle und Nachprüfung

`/var/lib/finmon-stream-check/run-<UTC>/` enthält `run.json`, `idle-system.csv`, `stream-system.csv` sowie Prozesssummen, komprimierte PID-Zeitreihen, Dienstzustände und HTTPS-Proben. `run.json` enthält den tatsächlichen Pfad zum Empfänger. Unter `/var/lib/private/finmon-cast-test/<InvocationID>/` liegen die Browser- und FFmpeg-Daten sowie `received.csv`, `receiver.json` und `result.json`. Alle Zeitstempel im Bericht sind UTC. Der Code nutzt für die Dauer eine monotone Systemuhr.

* `received.csv` enthält für jedes Bild Index, Zeitstempel in ms, Ankunft ab dem ersten Bild in µs, Größe des AVC-Pakets, Keyframe-Markierung und gesamten FLV-Zähler. `receiver.json` schließt auch die Abschlussdaten des Containers ein.
* `enc_pre.csv` enthält ohne Kopfzeile `n,ni,pts,ptsi,tbi,ti`. Das sind Ausgabefolge, zugehöriger Eingangsindex, Ausgabe- und Eingangszeitstempel, Eingangszeitbasis und Eingangszeit in Sekunden. `progress.jsonl` protokolliert kumulative FFmpeg-Werte. Die effektiven Bilder/s ergeben sich aus dem Abgleich von Frames, PTS und Laufzeit.
* FLV speichert Zeitstempel in Millisekunden. Bei diesem Test liegen die Bildanfänge bei 0 ms bis 599.967 ms. Die Laufzeit umfasst das letzte Bild. Aus 18.000 Bildern bei 30 FPS ergeben sich exakt 600,000 s. Die Medienzeit ist von der variablen TCP-Ankunftszeit zu unterscheiden.
* Die temporäre Empfangsdatei `received.flv` braucht je Durchlauf etwa 510 MB. Sie ist für die nachgelagerte Dekodierung vorgesehen. Nach der Prüfung kann sie gezielt im jeweiligen Laufverzeichnis entfernt werden. Bei einer erneuten Messung werden die bisherigen Protokolle nicht überschrieben.
* `eth0` zählt den gesamten Hostverkehr einschließlich anderer Dienste. `lo` enthält beide Enden des lokalen Tests und weitere lokale Verbindungen. Niemals beide Richtungen zum Upload addieren. Die Projektion für externe Auslieferung multipliziert die empfangenen FLV-Bytes mit 8 und teilt durch 600 s. Die tatsächliche Übertragungsrate auf einer externen Verbindung hängt zusätzlich von Protokoll, Paketgrößen und Wiederholungen ab.

### Offline-Prüfung nach dem Benchmark

Die folgenden Schritte setzen eine erfolgreich beendete Messung und die zugehörige Datei `received.flv` voraus. Messprotokolle können Prozessnamen, Dienstnamen und Containerdaten enthalten. Halte sie ebenso wie die Aufnahmen außerhalb des Repositorys. Mit `bin/verify` läuft die Dekodierung in einer separaten Unit ohne Netzwerk bei maximal 95 % einer vCPU. Die Ausgabeverzeichnisse der Nachprüfung sind ebenfalls privat. Auf dem Host ist kein zusätzliches FFmpeg nötig.

```sh
# RUN auf den Pfad aus der Zeile „directory“ des gewünschten Messlaufs setzen.
RUN=/var/lib/finmon-stream-check/run-YYYYMMDDThhmmssZ
ID=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["invocation"])' "$RUN/run.json")
/opt/finmon-stream/bin/verify "$ID"
# Erst nach erfolgreichem Abschluss die Kennung aus der Zeile „Proof“ einsetzen.
PROOF=/var/lib/private/finmon-cast-proof/KENNUNG_DER_PRUEFUNG
python3 -B /opt/finmon-stream/proof/analyse.py "$RUN" "$PROOF"
```

`analyse.py` gleicht Paketfolge, Zeitstempel, FFmpeg-Zähler und dekodierte Bilder ab. Es erzeugt `analysis.json` und `by-second.csv`. Die Nachprüfung erzeugt für das unveränderte Standardprogramm einen Ausschnitt aus 00:00–00:04, 02:56–03:02, 04:56–05:02, 06:56–07:02, 08:56–09:02 und 09:56–10:00. Die Segmente liegen auf Schlüsselbildern. Bei Änderungen des Szenenprogramms können die Übergänge an anderen Stellen liegen.

## Installation und Aktualisierung

Der Server behält seine eigenen Paketquellen und seine vorhandenen Container. `bin/build-runtime` bezieht das Debian-Archivschlüsselpaket über die bestehenden signierten Ubuntu-Quellen. Es verwendet eine eigene APT-Konfiguration samt separatem Status und Cache, lädt signierte Debian-13-Paketlisten einschließlich Sicherheitsaktualisierungen und entpackt die Pakete mit `dpkg-deb -x` ausschließlich in `rootfs.new`. Es führt keine Debian-Paketinstallationsskripte im Host aus. Die vollständige Paketliste einschließlich SHA-256 steht in `rootfs/packages.sha256`. Die Zertifikatsdatei von Ubuntu wird ausschließlich lesbar eingebunden.

Die private Laufzeit belegt rund 1,1 GiB. Git enthält nur die Quellen, Konfiguration und die Referenzprüfsummen. [packages.sha256](packages.sha256) dokumentiert die Paketdateien vom Testtag. Der Neuaufbau kann aktuellere Sicherheitsversionen liefern und erzeugt eine eigene Liste in `rootfs.new/packages.sha256`.

Benötigt werden systemd mit cgroup v2 und IP-Filterung, ein AppArmor-Profil für die Chromium-Sandbox, Python 3, Bash, APT, curl, Docker für die Zustandsabfrage und die lokal über HTTPS erreichbare Anwendung. Die Konfiguration ist auf `feichti-app` zugeschnitten. Der Benchmark prüft den Hostnamen und die in `bin/measure.py` aufgeführten Produktivdienste. Er erfasst den Netzwerkverkehr über `eth0` und `lo`. Bei einer Portierung auch die lokale Namensauflösung in `bin/build-runtime`, die URL und Browserregeln in `app/display.py` und die Ressourcengrenzen prüfen.

### Erstinstallation aus dem Repository

Die Befehle mit Root-Rechten aus dem Hauptverzeichnis eines geprüften Checkouts ausführen. Die erste Gruppe legt das Zielverzeichnis neu an. Ein bereits vorhandenes Ziel bleibt unberührt.

```sh
(
  set -eu
  cd streaming
  dst=/opt/finmon-stream
  mkdir -m 0755 "$dst"
  install -d -m 0755 "$dst/app" "$dst/bin" "$dst/conf" "$dst/proof"
  install -m 0644 app/*.py "$dst/app/"
  install -m 0755 bin/build-runtime bin/measure.py bin/verify "$dst/bin/"
  install -m 0644 bin/check.py "$dst/bin/"
  install -m 0644 conf/finmon-stream@.service conf/local.conf "$dst/conf/"
  install -m 0644 proof/*.py "$dst/proof/"
  install -m 0644 README.md packages.sha256 "$dst/"
)
```

### Laufzeit aufbauen und Dienst einrichten

Nach dem Kopieren der Dateien die Laufzeit in einem neuen Verzeichnis bauen. `bin/build-runtime` bricht ab, falls `rootfs.new` bereits existiert. Die installierte Laufzeit bleibt während des Builds verfügbar.

```sh
(
  set -eu
  cd /opt/finmon-stream
  systemd-run --unit=finmon-cast-build --wait --collect --pipe \
    -p CPUQuota=90% -p Nice=12 -p IOWeight=15 -p MemoryMax=1050M -p TasksMax=48 \
    /opt/finmon-stream/bin/build-runtime
  test -x rootfs.new/usr/bin/ffmpeg
  test -x rootfs.new/usr/lib/chromium/chromium
  test -x rootfs.new/usr/bin/Xvfb
)
```

**Aktualisierung einer bestehenden Installation.** Vor dem Austausch alle Instanzen und gegebenenfalls laufende Messungen beenden. Quellen, Konfiguration und Dienstdateien sichern. Bei Änderungen am Quellcode die aktualisierten Dateien mit den Rechten aus der Erstinstallation kopieren. Für den Build die gewünschte Fassung von `bin/build-runtime` verwenden. Die bisherige Laufzeit erst nach erfolgreichem Neubau unter einem freien Namen sichern.

Anschließend die geprüfte Laufzeit und die beiden Dienstdateien installieren. Bei der Erstinstallation ist das Ziel `rootfs` bereits frei. Der Aufruf von `@probe` prüft ein einzelnes Bild. Nur ein expliziter Aufruf von `@test` oder `@local` startet die Videoausgabe.

```sh
(
  set -eu
  cd /opt/finmon-stream
  test ! -e rootfs
  mv -T rootfs.new rootfs
  install -m 0644 conf/finmon-stream@.service /etc/systemd/system/
  install -D -m 0644 conf/local.conf /etc/systemd/system/finmon-stream@local.service.d/10-lifetime.conf
  systemctl daemon-reload
  systemctl start --wait finmon-stream@probe.service
)
```

Die eigene Laufzeit erhält keine automatischen Host-Paketupdates. Vor dauerhaftem Einsatz regelmäßige Neubauten und jeweils die Prüfung eines Einzelbilds, der Browser-Sandbox, der Anwendungsantworten und der Abbruchgrenzen einplanen. Bei einem Fehler alle Instanzen gestoppt lassen und die letzte geprüfte Laufzeit wieder nach `rootfs` verschieben. Ein Austausch erfordert keinen Neustart von Docker, Caddy oder einer Anwendung.

## Rückbau

Alle Instanzen stoppen. Die beiden installierten Unit-Dateien unter `/etc/systemd/system` aus dem vorherigen Abschnitt entfernen und `systemctl daemon-reload` ausführen. Die Verzeichnisse `/opt/finmon-stream`, `/var/lib/finmon-stream-check` sowie die privaten Verzeichnisse `finmon-cast-probe`, `finmon-cast-test`, `finmon-cast-proof` und gegebenenfalls `finmon-cast-local` unter `/var/lib/private` nach Sicherung der gewünschten Messdaten kontrolliert entfernen. Die von systemd verwalteten Verweise unter `/var/lib` beachten. Anwendungscontainer und Hostpakete bleiben unberührt.
