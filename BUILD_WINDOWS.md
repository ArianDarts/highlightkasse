# Windows-Build – Anleitung

Diese Anleitung erzeugt einen echten Windows-Build. Ein Linux-Build erzeugt
Linux-Pakete und ist **kein** Windows-`.exe`-Ersatz.

## 1. Build-Rechner vorbereiten

Erforderlich ist ein Windows-10- oder Windows-11-Rechner (64 Bit) mit:

1. **Microsoft C++ Build Tools** inklusive Workload
   „Desktop development with C++“ und Windows SDK.
2. **Node.js 22 LTS** (siehe `.nvmrc`) inklusive npm.
3. **Rust** mit der MSVC-Toolchain:

   ```powershell
   rustup default stable-x86_64-pc-windows-msvc
   ```

4. **WebView2 Runtime** für den Laufzeittest. Windows 11 bringt sie mit;
   für Windows 10 kann sie über den Evergreen-Bootstrapper installiert werden.
   Für die Auslieferung ist die WebView2-Laufzeit im Installer offline
   enthalten.

> **Internet nur zum Bauen:** Der Build-Rechner benötigt beim ersten Build
> Internet für `npm ci`, die Cargo-Abhängigkeiten, die Tauri-Werkzeuge
> (NSIS/WiX) und den WebView2-Offline-Installer. Der fertige Installer und die
> installierte Anwendung funktionieren danach vollständig ohne Internet.
> In einer Firewall-/Proxy-Umgebung müssen diese Downloads erlaubt sein.

Prüfen:

```powershell
node --version
npm --version
rustc --version
cargo --version
```

## 2. Sauberen Stand bauen

Im Projektordner:

```powershell
npm ci
npm test
npx tsc --noEmit
npm run tauri build -- --target x86_64-pc-windows-msvc
```

`npm run tauri build` ruft über `beforeBuildCommand` zusätzlich
`npm run build` auf (TypeScript-Prüfung + Vite-Produktions-Bundle).

## 3. Ausgabeorte

Nach erfolgreichem Build liegen die Artefakte unter:

```text
src-tauri\target\x86_64-pc-windows-msvc\release\highlightkasse.exe
src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\Highlightkasse_1.0.0_x64-setup.exe
src-tauri\target\x86_64-pc-windows-msvc\release\bundle\msi\Highlightkasse_1.0.0_x64_en-US.msi
```

Ohne explizites `--target` (native MSVC-Toolchain) lauten die Pfade:

```text
src-tauri\target\release\highlightkasse.exe
src-tauri\target\release\bundle\nsis\Highlightkasse_1.0.0_x64-setup.exe
src-tauri\target\release\bundle\msi\Highlightkasse_1.0.0_x64_en-US.msi
```

Die exakte Dateinamen-Schreibweise kann je nach Tauri-Version und
WiX-Sprachpaket geringfügig abweichen. Maßgeblich ist die Ausgabe des
Build-Befehls. Der NSIS-Installer ist die empfohlene Auslieferungsdatei.

## 4. Installer-Konfiguration

`src-tauri/tauri.conf.json` ist für die Auslieferung vorbereitet:

- **NSIS:** deutsche Installersprache, Installation für den aktuellen Benutzer,
  Startmenüordner „Highlightkasse“.
- **WebView2:** `offlineInstaller` – die Laufzeit wird eingebettet und der
  Installer benötigt keine Internetverbindung. Dadurch ist der Installer
  deutlich größer (ca. 130 MB zusätzlich).
- **MSI:** wird zusätzlich über `targets: "all"` erzeugt.
- **Icon:** `src-tauri/icons/icon.ico` und die PNG-Größen sind eingebunden.

## 5. Auslieferungspaket

Empfohlenes Paket:

```text
Highlightkasse_1.0.0_x64-setup.exe
README.md
```

Optional zusätzlich:

```text
Highlightkasse_1.0.0_x64_en-US.msi
```

Nicht mit ausliefern:

- `node_modules/`
- `src/`
- `src-tauri/target/` (außer den fertigen Artefakten)
- Testdaten oder `.hkc`-Beispieldateien mit echten Personendaten
- Entwicklungswerkzeuge

## 6. Windows-Abnahmetest (auf dem Windows-Rechner)

1. Installer ausführen und Anwendung über das Startmenü starten.
2. Neue Mannschaft anlegen, Speicherort auf einem beschreibbaren Laufwerk
   wählen.
3. Mitglieder, Preisregeln und einen Spieltag anlegen.
4. Ein Einzel-Highlight und ein Doppel-Shortleg erfassen.
5. Gesamtübersicht prüfen und alle vier PDFs exportieren.
6. Anwendung über „Profil wechseln“ schließen und die `.hkc`-Datei erneut
   öffnen; alle Daten und Berechnungen prüfen.
7. Netzwerkverbindung deaktivieren und die Anwendung erneut starten; Öffnen,
   Speichern und PDF-Export müssen weiterhin funktionieren.
8. Die `.hkc`-Datei auf einen zweiten Windows-Rechner kopieren und dort öffnen.

## 7. Code-Signierung

Der Build ist ohne Zertifikat unsigniert. Windows SmartScreen kann deshalb
beim ersten Start warnen. Für eine öffentliche Auslieferung ist ein
Code-Signing-Zertifikat erforderlich; die Tauri-Konfiguration unterstützt
`certificateThumbprint`, `digestAlgorithm` und `timestampUrl` unter
`bundle.windows`.

## 8. Ehrlicher Status dieser Umgebung

In der vorliegenden Linux-Umgebung wurde:

- der Frontend-Build, alle Vitest-Tests, `tsc`, die Rust-Tests, `rustfmt` und
  Clippy erfolgreich ausgeführt,
- **kein** Windows-Build erzeugt,
- die Anwendung **nicht** auf Windows gestartet oder getestet.

Der vollständige Tauri-Build scheitert unter Fedora in dieser Umgebung an
fehlenden Systembibliotheken (`glib-2.0`, `gtk+-3.0`, `webkit2gtk-4.1`,
`javascriptcoregtk-4.1`, `libsoup-3.0`, `librsvg-2.0`). Ein echter
Windows-Build und Windows-Laufzeittest müssen auf einem Windows-Rechner nach
den Schritten 1–6 erfolgen.
