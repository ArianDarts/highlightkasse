# Offene Punkte – Version 1.2.0

## Fachlich

**Keine offenen fachlichen Punkte.** Die Regeln aus `BUSINESS_RULES.md` und die
Abnahmefälle aus `TEST_PLAN.md` sind umgesetzt und automatisiert abgedeckt,
einschließlich Schema-Migration 1 → 2, Preis-Beibehaltung, Regelstrategien,
Mitgliederlöschung, historischer Werfer, Doppel-Shortlegs, Themes, nachträglicher
Teamumbenennung, Mehrfachanlage von Highlights und Beitragspflicht je Spieltag.

## Technisch und organisatorisch

Die folgenden Punkte sind keine fachlichen Lücken. Der Windows-Build selbst
ist über `.github/workflows/build.yml` umgesetzt und wird auf
`windows-latest` ausgeführt.

1. **Release-Tag und GitHub-Release stehen noch aus.**
   Die technische Version ist in `package.json`, `package-lock.json`,
   `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` und den Cargo-
   Lockdateien konsistent auf `1.2.0` gesetzt. Ein Tag `v1.2.0`, ein Push und
   ein GitHub-Release erfolgen erst nach ausdrücklicher Freigabe.

2. **Windows-Laufzeittest auf echter Hardware.**
   Der Actions-Workflow erzeugt den Installer. Ein manueller Test auf
   Windows 10/11 ohne Entwicklungsumgebung – inklusive Migration, Themes,
   Preis-Beibehaltung, Mitgliederlöschung, PDF-Export, nachträglicher
   Umbenennung, Mehrfachanlage und Beitragspflicht je Spieltag – bleibt der
   abschließende Abnahmeschritt. Die Prüfliste steht in
   `docs/PLAN_1.2.0.md` Abschnitt 10 und in `BUILD_WINDOWS.md`.

3. **Installer signieren.**
   Der NSIS-Installer ist unsigniert. Für eine öffentliche Verteilung ist ein
   Code-Signing-Zertifikat empfohlen, damit SmartScreen-Warnungen entfallen.

4. **Optional: CSP härten.**
   Eine getestete Content-Security-Policy würde die lokale Angriffsfläche
   weiter reduzieren. Sie wurde bewusst nicht ungetestet aktiviert.

5. **Optional: PDF-IPC effizienter gestalten.**
   Bei sehr großen PDFs könnte die Übergabe von einem JSON-Zahlenarray auf
   Base64 oder eine native Datei-URL umgestellt werden. Die aktuellen PDFs
   sind korrekt und vollständig.

6. **Optional: automatische Updates.**
   Version 1.2.0 enthält keinen Updater. Neue Versionen werden als Installer
   über GitHub Actions und GitHub Releases ausgeliefert.

7. **Optional: plattformübergreifende Pakete.**
   Die Anwendung ist für Windows vorgesehen. Linux-Pakete sind für die
   Entwicklung möglich, aber nicht Teil der offiziellen Auslieferung.
