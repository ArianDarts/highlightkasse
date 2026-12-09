# Windows-Build und Release über GitHub Actions

Der Windows-Build wird **nicht lokal auf dem Entwicklungsrechner** erzeugt,
sondern über GitHub Actions. Entwicklung und automatisierte Tests laufen lokal
unter Fedora/Linux; der Windows-Installer entsteht auf einem
`windows-latest`-Runner.

## 1. Ablauf im Überblick

1. Entwicklung und Tests lokal unter Fedora.
2. Änderungen auf `main` committen und pushen.
3. Der Workflow `.github/workflows/build.yml` läuft automatisch bzw. wird
   manuell gestartet.
4. Der Windows-Runner führt `npm ci`, `npm test` und den Tauri-Windows-Build
   aus.
5. Der NSIS-Installer wird als Workflow-Artefakt
   `Highlightkasse-Windows-Installer` bereitgestellt.
6. Ein Tag `v*` erzeugt zusätzlich ein GitHub-Release mit dem Installer.

## 2. Trigger des Workflows

Der Workflow `Windows Build` wird ausgelöst durch:

- **`workflow_dispatch`:** manueller Start über die GitHub-Oberfläche
  (Actions → Windows Build → Run workflow).
- **Push auf `main`:** automatischer Build nach jedem Merge/Push.
- **Tag `v*`:** Release-Build, z. B. `v1.2.0`.

## 3. Was der Workflow tut

Auf `windows-latest`:

1. Repository auschecken (`actions/checkout@v4`).
2. Bei einem Tag `v*`: prüfen, ob der Tag exakt `v<package.json version>`
   entspricht. Bei Abweichung bricht der Workflow ab.
3. Node.js 22 mit npm-Cache installieren.
4. Rust-Toolchain `stable` mit Target `x86_64-pc-windows-msvc` installieren.
5. Rust-Cache für `src-tauri/target` wiederherstellen.
6. `npm ci` ausführen.
7. `npm test` ausführen.
8. `npm run tauri build -- --target x86_64-pc-windows-msvc` ausführen.
   Der `beforeBuildCommand` ruft zusätzlich `npm run build` auf
   (TypeScript-Prüfung + Vite-Produktions-Bundle).
9. Den NSIS-Installer
   `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/*-setup.exe`
   als Artefakt `Highlightkasse-Windows-Installer` hochladen
   (Aufbewahrung: 14 Tage).
10. Bei einem Tag `v*`: GitHub-Release
    „Highlightkasse v…“ mit automatisch generierten Release Notes und dem
    Installer als Anhang erstellen.

## 4. Installer herunterladen

Nach einem erfolgreichen Lauf:

1. GitHub → Actions → „Windows Build“ → gewünschten Lauf öffnen.
2. Im Bereich „Artifacts“ das Paket `Highlightkasse-Windows-Installer`
   herunterladen.
3. Das ZIP enthält den NSIS-Installer
   `Highlightkasse_<Version>_x64-setup.exe`.
4. Bei einem Tag-Release steht derselbe Installer zusätzlich direkt auf der
   Release-Seite bereit.

Die Versionsnummer im Dateinamen entspricht der technischen Projektversion aus
`package.json`/`src-tauri/tauri.conf.json`/`src-tauri/Cargo.toml`. Für Version
1.2.0 ist das `1.2.0`.

## 5. Version und Tag

- Die Version steht in `package.json`, `src-tauri/tauri.conf.json` und
  `src-tauri/Cargo.toml`; sie muss übereinstimmen.
- Ein Release-Tag muss exakt `v<Version>` lauten, z. B. `v1.2.0` bei
  `"version": "1.2.0"`.
- Der Tag-Workflow prüft diese Übereinstimmung und bricht bei Abweichung ab.
- Für Version 1.2.0 ist die Version auf `1.2.0` gesetzt. Tag und Release
  erfolgen erst nach ausdrücklicher Freigabe.

## 6. Lokale Entwicklung und Prüfungen unter Fedora

Diese Prüfungen ersetzen den Windows-Build nicht, decken aber Fachlogik,
Frontend, Persistenzkern und Migration vollständig ab:

```bash
npm ci
npx tsc --noEmit
npm test
npm run build

~/.cargo/bin/cargo test --manifest-path src-tauri/persistence-core/Cargo.toml
~/.cargo/bin/cargo fmt --manifest-path src-tauri/persistence-core/Cargo.toml -- --check
~/.cargo/bin/cargo clippy --manifest-path src-tauri/persistence-core/Cargo.toml --all-targets -- -D warnings
```

Ein vollständiger Tauri-Build unter Fedora benötigt zusätzlich die
GUI-Systembibliotheken (`webkit2gtk4.1-devel`, `gtk3-devel`,
`libappindicator-gtk3-devel`, `librsvg2-devel`, `openssl-devel`). Fehlen sie,
ist das kein Hindernis für den Windows-Build über Actions; der
Persistenzkern ist separat testbar.

## 7. Installer-Konfiguration

`src-tauri/tauri.conf.json` ist für die Auslieferung vorbereitet:

- **NSIS:** deutsche Installersprache, Installation für den aktuellen
  Benutzer, Startmenüordner „Highlightkasse“.
- **WebView2:** `offlineInstaller` – die Laufzeit wird eingebettet und der
  Installer benötigt keine Internetverbindung. Dadurch ist der Installer
  deutlich größer.
- **Targets:** `all`; der Workflow stellt den NSIS-Installer als Artefakt
  bereit.
- **Icon:** `src-tauri/icons/icon.ico` und die PNG-Größen sind eingebunden.

## 8. Windows-Abnahmetest

Der Actions-Build erzeugt den Installer, ersetzt aber keinen Laufzeittest auf
einem echten Windows-System. Nach dem Download:

1. Installer ausführen und Anwendung über das Startmenü starten.
2. Neue Mannschaft anlegen, Speicherort auf einem beschreibbaren Laufwerk
   wählen.
3. Mitglieder, Preisregeln und einen Spieltag anlegen.
4. Ein Einzel-Highlight und ein Doppel-Shortleg erfassen.
5. Preisregel ändern und sowohl „Alle Highlights aktualisieren“ als auch
   „Bisherige Preise beibehalten“ prüfen.
6. Ein Mitglied endgültig löschen und beide Varianten („Highlights löschen“,
   „Highlights behalten“) prüfen.
7. Light- und Dark-Theme umschalten und die Auswahl nach einem Neustart
   prüfen.
8. Eine `.hkc`-Datei der Schema-Version 1 öffnen und die Migration samt
   Sicherungskopie prüfen.
9. Gesamtübersicht prüfen und alle vier PDFs exportieren.
10. Anwendung über „Profil wechseln“ schließen und die `.hkc`-Datei erneut
    öffnen; alle Daten und Berechnungen prüfen.
11. Netzwerkverbindung deaktivieren und die Anwendung erneut starten; Öffnen,
    Speichern und PDF-Export müssen weiterhin funktionieren.
12. Die `.hkc`-Datei auf einen zweiten Windows-Rechner kopieren und dort
    öffnen.

Die vollständige Prüfliste für 1.2.0 einschließlich Teamumbenennung,
Mehrfachanlage, Beitragspflicht je Spieltag und Preisbeibehaltung steht in
`docs/PLAN_1.2.0.md` Abschnitt 10.

## 9. Code-Signierung

Der Installer ist unsigniert. Windows SmartScreen kann deshalb beim ersten
Start warnen. Für eine öffentliche Auslieferung ist ein
Code-Signing-Zertifikat erforderlich; die Tauri-Konfiguration unterstützt
`certificateThumbprint`, `digestAlgorithm` und `timestampUrl` unter
`bundle.windows`.

## 10. Status dieser Umgebung

- Entwicklung, Frontend-Build, Vitest-Tests, TypeScript-Prüfung,
  Persistenzkern-Tests und rustfmt laufen lokal unter Fedora.
- Der Windows-Build ist im GitHub-Actions-Workflow definiert und wird dort
  auf `windows-latest` erzeugt.
- Ein vollständiger Tauri-Build unter Fedora scheitert an fehlenden
  GUI-Systembibliotheken; das ist für den Actions-Build nicht relevant.
- Der Installer ist unsigniert; ein Windows-Laufzeittest auf echter Hardware
  bleibt ein manueller Abnahmeschritt.
