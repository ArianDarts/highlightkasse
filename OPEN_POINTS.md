# Offene Punkte – Version 1.0.0

## Fachlich

**Keine offenen fachlichen Punkte.** Die Regeln aus `BUSINESS_RULES.md` und die
Abnahmefälle aus `TEST_PLAN.md` sind umgesetzt und automatisiert abgedeckt.

> **Wichtig:** `TEST_PLAN.md` §10 verlangt zusätzlich einen erfolgreichen
> Windows-Build und einen Start auf Windows 10/11 ohne Entwicklungsumgebung.
> Diese beiden Kriterien sind in der vorliegenden Umgebung noch **nicht**
> erfüllt. Die fachlichen Tests sind grün, die Windows-Abnahme steht aus.

## Technisch und organisatorisch

Die folgenden Punkte sind keine fachlichen Lücken, sondern Schritte der
Auslieferung oder optionale spätere Verbesserungen.

1. **Windows-Build auf einem Windows-Rechner erzeugen.**
   In dieser Umgebung wurde kein Windows-Build erstellt. Die exakte Anleitung
   steht in `BUILD_WINDOWS.md`.

2. **Windows-10/11-Laufzeittest durchführen.**
   Installer starten, vollständigen Ablauf inklusive PDF-Export und erneutem
   Öffnen der `.hkc`-Datei prüfen. Erst danach ist die Windows-Auslieferung
   tatsächlich abgenommen.

3. **Installer signieren.**
   Für eine öffentliche Verteilung ist ein Code-Signing-Zertifikat empfohlen,
   damit SmartScreen-Warnungen entfallen.

4. **Auslieferungspaket schnüren.**
   NSIS-Installer, Benutzer-README und ggf. MSI zusammenstellen; keine
   Entwicklungsdateien, Testdaten oder echten `.hkc`-Dateien beilegen.

5. **Optional: CI für Windows.**
   Ein GitHub-Actions-/CI-Job auf `windows-latest` kann Build, Tests und
   Installererzeugung reproduzierbar machen.

6. **Optional: PDF-IPC effizienter gestalten.**
   Bei sehr großen PDFs könnte die Übergabe von einem JSON-Zahlenarray auf
   Base64 oder eine native Datei-URL umgestellt werden.

7. **Optional: CSP härten.**
   Eine getestete Content-Security-Policy würde die lokale Angriffsfläche
   weiter reduzieren. Sie wurde bewusst nicht ungetestet aktiviert.

8. **Optional: plattformübergreifende Pakete.**
   Die Anwendung ist für Windows vorgesehen. Linux-Pakete sind für die
   Entwicklung möglich, aber nicht Teil der offiziellen Auslieferung.
