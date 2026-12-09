# Highlightkasse – Entwicklerdokumentation

## Technischer Stack

- **Tauri 2** als Desktop-Shell und Paketierung
- **React 18 + TypeScript** für die Oberfläche
- **Vite 5** als Entwicklungs-Server und Bundler
- **SQLite** über `rusqlite` (gebündelt) als portable `.hkc`-Datei
- **pdfmake 0.3** mit eingebettetem Roboto-VFS für offlinefähige PDFs
- **Vitest + Testing Library** für Frontend-, Domain- und UI-Tests
- **Rust-Tests, rustfmt und Clippy** für die Persistenzschicht

Die Anwendung benötigt zur Laufzeit keine Netzwerkverbindung und enthält keine
Telemetrie. Saison-Daten liegen ausschließlich in der vom Benutzer gewählten
`.hkc`-Datei.

## Voraussetzungen

### Alle Plattformen

- Node.js 22 (siehe `.nvmrc`)
- stabiles Rust-Toolchain (siehe `rust-toolchain.toml`), mindestens 1.77.2
- npm

### Windows 10/11

Der Windows-Build wird über GitHub Actions auf `windows-latest` erzeugt. Für
die lokale Entwicklung unter Windows wären zusätzlich nötig:

- Microsoft C++ Build Tools mit „Desktop development with C++“
- Windows SDK
- Rust-Toolchain `stable-x86_64-pc-windows-msvc`
- WebView2 Runtime für den Lauf

Diese lokale Windows-Umgebung ist für die Entwicklung nicht erforderlich;
maßgeblich ist der Actions-Build. Siehe `BUILD_WINDOWS.md`.

### Fedora/Linux

Für einen vollständigen Tauri-Build werden zusätzlich benötigt:

```bash
sudo dnf install webkit2gtk4.1-devel gtk3-devel libappindicator-gtk3-devel \
  librsvg2-devel openssl-devel
```

Für Debian/Ubuntu heißen die Pakete unter anderem `libwebkit2gtk-4.1-dev`,
`libgtk-3-dev`, `libappindicator3-dev`, `librsvg2-dev` und `libssl-dev`.

Fehlen diese Bibliotheken, laufen Frontend-, Domain- und
Persistenzkern-Tests weiterhin; der native Tauri-Build wird dann über GitHub
Actions erzeugt.

## Installation und Entwicklung

```bash
npm ci
npm run dev        # nur React im Browser, http://localhost:1420
npm run tauri dev  # vollständige Desktop-Anwendung
```

## Tests und Prüfungen

```bash
npm test                              # Vitest, alle Frontend-/Domain-Tests
npx tsc --noEmit                      # TypeScript-Prüfung
npm run build                         # TypeScript + Produktions-Bundle
```

Rust-Persistenzkern (Cargo ggf. über `~/.cargo/bin/cargo`):

```bash
cargo test --manifest-path src-tauri/persistence-core/Cargo.toml
cargo fmt --manifest-path src-tauri/persistence-core/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/persistence-core/Cargo.toml --all-targets -- -D warnings
```

Ein vollständiger Tauri-Build benötigt die Systembibliotheken der jeweiligen
Plattform:

```bash
npm run tauri build
```

Der offizielle Windows-Build läuft über `.github/workflows/build.yml`. Details
zu Artefakt und Release stehen in `BUILD_WINDOWS.md`.

## Projektstruktur

```text
src/
  App.tsx                    Startansicht, Profilwechsel, Verlaufsliste
  application/               Use Cases, Dialogadapter, PDF-Aufbau
    pdf/report.ts            die vier PDF-Berichte
    profile.ts               ProfileSession (laden, speichern, löschen)
    profileWorkflow.ts       native Dialoge und .hkc-Dateinamen
    recentProfiles.ts        lokale Verlaufsliste (localStorage)
  domain/                    verbindliche Fachlogik, keine UI-Abhängigkeit
    billing.ts               zentrale Beitragsberechnung
    priceRules.ts            Regelstrategien und Neuberechnung
    retention.ts             vorübergehende Preis-Beibehaltung
    memberDeletion.ts        Mitgliedslöschung mit zwei Strategien
    season.ts                Mutations-Fassade
    preview.ts               Vorschauen für Regel- und Mitgliederänderungen
    overview.ts/statistics.ts Aggregationen
  persistence/               typisierter Tauri-Gateway
  ui/                        React-Seiten und Komponenten
    theme.ts                 Light/Dark-Theme und Persistenz
    components/ThemeToggle.tsx
  styles.css                 globale Gestaltung und zentrale Theme-Tokens
src-tauri/
  src/commands/mod.rs        IPC-Grenze
  src/persistence/           Anbindung an den Persistenzkern
  persistence-core/          SQLite, Schema V2, Profile, Exporte (eigenes Crate)
  tauri.conf.json            Fenster, Bundle, Windows-Installer
docs/
  WORKLOG_1.1.0.md           Umsetzungsprotokoll WP1–WP12 (Version 1.1.0)
  PLAN_1.2.0.md              Umsetzungsstand und Prüfliste Version 1.2.0
```

## Architekturregeln

- **Schichtentrennung:** UI → Application → Domain → Persistence.
- **Keine SQL-Zugriffe in React.** Die Oberfläche nutzt ausschließlich den
  typisierten Tauri-Gateway; SQL-Strings werden nie aus dem Frontend übergeben.
- **Geld ist Integer-Cent.** Es werden keine Fließkommazahlen für Geld
  gespeichert oder berechnet.
- **Preise werden regulär abgeleitet, nicht festgeschrieben.** Der Preis kommt
  aus der aktuell zugeordneten Preisregel. Eine ausdrücklich gewählte,
  vorübergehende Beibehaltung wird in den `retained_*`-Feldern gespeichert und
  bei einer vollständigen Neuberechnung entfernt.
- **Regeländerungen sind strategiegesteuert.** `recalculate` rechnet neu,
  `retain` hält den bisherigen Preis; Regel-Löschung kennt zusätzlich
  `delete-highlights`, `keep-highlights` und `keep-prices`.
- **Mitgliederlöschung ist explizit.** `delete-highlights` entfernt die
  betroffenen Highlights, `keep-highlights` behält sie mit historischem
  Werfernamen (`member_id = NULL`).
- **Eine Datei pro Saison.** Es gibt keine zweite versteckte Datenbank. Die
  Verlaufsliste in `localStorage` enthält nur Pfade und Anzeigenamen.
- **Transaktionen:** Der vollständige Saisonstand wird in einer SQLite-
  Transaktion ersetzt; Spieltags-, Regel- und Mitgliederlöschungen laufen
  transaktional.
- **Theme zentral:** Light/Dark werden über `data-theme`, `color-scheme` und
  einen gemeinsamen CSS-Token-Satz gesteuert.
- **PDF:** Layout in `application/pdf`, Aggregation ausschließlich aus der
  Domain. Die PDF-Bibliothek wird erst beim Export nachgeladen.

## Version anheben

Die Version steht an vier Stellen und muss gemeinsam geändert werden:

1. `package.json` (und `package-lock.json`)
2. `src-tauri/Cargo.toml`
3. `src-tauri/persistence-core/Cargo.toml`
4. `src-tauri/tauri.conf.json`

Die Oberfläche liest die Version aus `package.json` (`src/version.ts`), die
native Profil-Metadaten aus `CARGO_PKG_VERSION`. Anschließend `cargo check`
ausführen, damit `Cargo.lock` aktualisiert wird.

Der Tag-Workflow akzeptiert nur Tags der Form `v<Version>` und prüft die
Übereinstimmung mit `package.json`. Für den Entwicklungsstand 1.2.0 sind alle
Versionsangaben konsistent auf `1.2.0` gesetzt.

## Datenbank und Profile

- Endung: `.hkc`
- Schema-Version: **2** (Migration von Version 1 mit Sicherungskopie)
- Anwendungs-ID: `de.highlightkasse.hkc`
- SQLite-Einstellungen: `foreign_keys = ON`, `journal_mode = DELETE`,
  `synchronous = FULL`
- Beim Öffnen: Integritätsprüfung, Schema-Prüfung, Migration mit Backup
- Speichern: vollständiger Saisonstand in einer Transaktion
- Neue Profile werden zunächst in eine temporäre Datei geschrieben und erst
  danach an den Zielpfad verschoben.
- `highlight_event_thrower.member_id` ist nullable; historische Werfer
  behalten ihren `display_name_snapshot`.
- `highlight_event` besitzt optionale `retained_*`-Felder für die
  vorübergehende Preis-Beibehaltung.

## Tests mit realistischen Daten

- `src/domain/__tests__/fixtures.ts` enthält die Saison-Standarddaten.
- `src/domain/__tests__/retention.test.ts` prüft Preis-Beibehaltung und ihre
  Beendigung.
- `src/domain/__tests__/ruleChangeStrategy.test.ts` prüft Regeländerungen und
  alle drei Löschstrategien.
- `src/domain/__tests__/memberDeletion.test.ts` prüft beide
  Mitgliederlöschstrategien, historische Werfer und doppelte Shortlegs.
- `src/ui/theme.test.tsx` prüft Light/Dark, Speicherung und Wiederherstellung.
- `src/application/__tests__/v12Regression.test.ts` prüft das Zusammenspiel
  von Teamumbenennung, Mehrfachanlage, Beitragspflicht und Preisbeibehaltung
  über Speichern und Wiederöffnen.
- `src/application/__tests__/pdfExport.test.ts` prüft alle vier PDF-Arten,
  Umlaute, Eurozeichen, Seitenumbrüche, unvollständige Summen sowie
  Batch-Doppel-Shortlegs und Beitragspflicht mit PDF.js.
- `src-tauri/persistence-core/tests/profile_integration.rs` prüft Anlegen,
  Speichern, Schließen, erneutes Öffnen, Isolation, Kaskaden,
  Schema-Migration und beibehaltene Preise.

Die Rust-Persistenztests sind in der lokalen Fedora-Umgebung nicht ausführbar,
weil kein C-Compiler (`cc`) vorhanden ist (`error: linker 'cc' not found`).
Maßgeblich sind die CI und die Windows-Toolchain; es wird nicht behauptet, dass
sie lokal erfolgreich gelaufen sind.

## Bekannte Einschränkungen

Siehe `KNOWN_LIMITATIONS.md`. Der Windows-Build läuft über GitHub Actions; ein
Windows-Laufzeittest auf echter Hardware bleibt ein manueller Abnahmeschritt.
Details: `BUILD_WINDOWS.md`.
