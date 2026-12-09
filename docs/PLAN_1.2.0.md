# Umsetzungsplan Highlightkasse 1.2.0

Stand: 2026-12-09  
Ausgangsstand: `main`, Commit `29264ff` (Version 1.1.0)  
Status: **WP1–WP7 umgesetzt und geprüft; Release-Vorbereitung für 1.2.0 abgeschlossen (Version 1.2.0 gesetzt, kein Commit/Tag/Release)**

## 0. Umsetzungsstatus

| WP | Inhalt | Status |
| --- | --- | --- |
| WP1 | Mannschaft umbenennen | **abgeschlossen (2026-12-09)** |
| WP2 | Batch-Anlage in der Domain | **abgeschlossen (2026-12-09)** |
| WP3 | Anzahl-Feld in der Highlight-UI | **abgeschlossen (2026-12-09)** |
| WP4 | Beitragspflicht-Fachlogik | **abgeschlossen (2026-12-09)** |
| WP5 | Beitragspflicht-UI | **abgeschlossen (2026-12-09)** |
| WP6 | Preislistenlayout | **abgeschlossen (2026-12-09)** |
| WP7 | Regression, Doku, Abschlussprüfung | **abgeschlossen (2026-12-09)** |

### WP1 – Umsetzungsnotizen

**Umgesetzt**

- Domain: `renameTeamProfile(season, profileName, now?)` in
  `src/domain/season.ts`. Trimmt den Namen, lehnt leere Namen mit
  `INVALID_INPUT` ab, aktualisiert `profileName` und `updatedAt` und lässt
  alle übrigen Profil- und Saisonfelder unverändert.
- Application: Die Umbenennung läuft über den bestehenden Pfad
  `ProfileSession.update` → `saveSeason`; kein neuer Gateway oder
  Persistenzbefehl nötig.
- UI: Aktion „Mannschaft umbenennen“ in der Kopfzeile (`AppShell`), Dialog mit
  vorausgefülltem Namen, Validierung und Fehleranzeige. Bei einem
  Speicherfehler bleibt der alte Name sichtbar.
- Verlaufsliste: `RecentProfileStore.updateName` aktualisiert Name und
  Saisonbezeichnung des bestehenden Eintrags, ohne Reihenfolge,
  Öffnungszeitpunkt oder Pfad zu verändern. `App` reicht die Umbenennung nach
  erfolgreichem Speichern weiter.
- Persistenz: Keine Schemaänderung. `team_profile.profile_name` wird bereits
  beim vollständigen Speichern der Saison geschrieben.

**Geänderte Dateien**

- `src/domain/season.ts`
- `src/application/recentProfiles.ts`
- `src/App.tsx`
- `src/ui/layout/AppShell.tsx`
- `src/styles.css`
- `src/domain/__tests__/teamProfile.test.ts` (neu)
- `src/application/__tests__/recentProfiles.test.ts`
- `src/ui/layout/AppShell.test.tsx`
- `src/ui/App.test.tsx`
- `src-tauri/persistence-core/tests/profile_integration.rs`
- `docs/PLAN_1.2.0.md`

**Prüfergebnis**

- `npx tsc --noEmit`: ohne Fehler.
- `npm test`: 32 Testdateien, 288 Tests, alle bestanden
  (vorher 31 Dateien / 280 Tests; +8 neue Tests).
- `npm run build`: erfolgreich.
- Rust-Test `renamed_profile_name_persists_without_changing_the_file_path`
  ergänzt. Lokale Ausführung nicht möglich, weil in der Umgebung weder
  `cargo` im `PATH` noch ein C-Compiler (`cc`) verfügbar ist; die
  Ausführung erfolgt über die bestehende CI/Tauri-Toolchain.
- Keine Versionsänderung, kein Commit, kein Push, kein Tag, kein Release.

### WP2 – Umsetzungsnotizen

**Umgesetzt**

- Domain: `addHighlights(season, input)` in `src/domain/season.ts`.
  - Input: `gameDayId`, `category`, `eventType`, `numericValue`,
    `throwerMemberIds`, optional `count` (Standard 1).
  - Validiert vor der Erzeugung: Anzahl (`Number.isSafeInteger` und `>= 1`),
    Spieltag, Highlight-Wert und Werferkonfiguration.
  - Delegiert jedes Ereignis an die bestehende `addSingleHighlight`- bzw.
    `addDoubleShortleg`-Logik. Dadurch bleiben Werferprüfung,
    Preisregelzuweisung über `assignRuleForNewHighlight`, ID-Vergabe und
    Zeitstempelkonventionen unverändert.
  - Erzeugt eigenständige Ereignisse mit fortlaufenden IDs. Bei
    Doppel-Shortlegs entstehen mehrere Ereignisse mit denselben zwei Werfern.
  - Arbeitet unveränderlich: Bei einem Fehler wird kein neuer Saisonstand
    zurückgegeben, es entstehen keine Teilbestände.
  - Bestehende Highlights werden nicht neu berechnet; `retained*`-Felder
    bleiben unberührt.
- Keine UI-, Persistenz- oder Schemaänderung.

**Geänderte Dateien**

- `src/domain/season.ts`
- `src/domain/__tests__/highlightBatch.test.ts` (neu)
- `docs/PLAN_1.2.0.md`

**Prüfergebnis**

- `npx tsc --noEmit`: ohne Fehler.
- `npm test`: 33 Testdateien, 299 Tests, alle bestanden
  (vorher 32 Dateien / 288 Tests; +11 neue Tests).
- `npm run build`: erfolgreich.
- Keine Versionsänderung, kein Commit, kein Push, kein Tag, kein Release.

### WP3 – Umsetzungsnotizen

**Umgesetzt**

- UI: Im Dialog „Highlight hinzufügen“ gibt es ganz unten ein Feld „Anzahl“
  (`type="number"`, `inputMode="numeric"`, `min=1`, `step=1`).
  Standardwert ist `1`; im Bearbeiten-Modus wird das Feld nicht angezeigt.
- Eingabe: Positive ganze Zahlen werden akzeptiert. `0`, negative Werte,
  Dezimalzahlen und nicht numerische Eingaben werden vor dem Speichern
  abgelehnt und mit „Die Anzahl muss eine positive ganze Zahl sein.“
  angezeigt. Das Formular nutzt `noValidate`, damit die eigene,
  verständliche Validierung greift.
- Verhalten: Bei Anzahl 1 bleibt der bisherige Ablauf unverändert. Bei
  Anzahl > 1 wird die Domain-Funktion `addHighlights` verwendet; es entstehen
  eigenständige Ereignisse. Bei Doppel-Shortlegs werden dieselben zwei Werfer
  für jedes Ereignis übernommen.
- Nach erfolgreichem Speichern wird der Dialog wie bisher geschlossen und die
  Spieltagsansicht aktualisiert. Bei einem Speicherfehler bleibt der Dialog
  mit allen Eingaben geöffnet und zeigt die Fehlermeldung an.
- Keine Geschäftslogik in React-Komponenten, keine Änderung der
  Abrechnungslogik, keine Persistenz- oder Schemaänderung.

**Geänderte Dateien**

- `src/ui/pages/GameDaysPage.tsx`
- `src/ui/pages/GameDaysPage.test.tsx`
- `src/ui/layout/AppShell.test.tsx`
- `docs/PLAN_1.2.0.md`

**Prüfergebnis**

- `npx tsc --noEmit`: ohne Fehler.
- `npm test`: 33 Testdateien, 306 Tests, alle bestanden
  (vorher 33 Dateien / 299 Tests; +7 neue Tests).
- `npm run build`: erfolgreich.
- Keine Versionsänderung, kein Commit, kein Push, kein Tag, kein Release.

### WP4 – Umsetzungsnotizen

**Umgesetzt**

- Domain: `setGameDayMemberLiability(season, gameDayId, memberId, isLiable)`
  in `src/domain/season.ts`.
  - Prüft den Spieltag über die bestehende `getGameDayOrThrow`-Logik
    (`NOT_FOUND` bei unbekanntem Spieltag).
  - Verwendet ausschließlich den vorhandenen `GameDayMember`-Snapshot.
    Fehlt der Snapshot für Spieltag und Mitglied, wird `NOT_FOUND` mit
    `gameDayId` und `memberId` ausgelöst.
  - Ersetzt nur `isLiable` des Ziel-Snapshots; `memberId`, `gameDayId`,
    `displayNameSnapshot` und `createdAt` bleiben unverändert.
  - Arbeitet unveränderlich: Die ursprüngliche Season und alle anderen
    Snapshots bleiben unberührt. Andere Spieltage, Mitglieder, Highlights,
    Preisregeln und das Profil bleiben referenziell unverändert.
- Abrechnung: `calculateEventBilling` berücksichtigt `isLiable` bereits.
  `src/domain/billing.ts` wurde nicht verändert.
- Werferzulässigkeit: `assertThrowerEligible` prüft weiterhin nur den
  Mitgliedsstatus. Nicht beitragspflichtige aktive Mitglieder können daher
  unverändert als Werfer erfasst werden.
- Standardverhalten: `buildGameDaySnapshot` legt neue Snapshots unverändert
  mit `isLiable = true` an; auch nachträglich angelegte Mitglieder erhalten
  bei neuen Spieltagen eine beitragspflichtige Momentaufnahme.
- Keine UI-, Persistenz- oder Schemaänderung.

**Geänderte Dateien**

- `src/domain/season.ts`
- `src/domain/__tests__/gameDayLiability.test.ts` (neu)
- `src/domain/__tests__/billing.test.ts`
- `src/application/__tests__/profileSession.test.ts`
- `docs/PLAN_1.2.0.md`

**Prüfergebnis**

- `npx tsc --noEmit`: ohne Fehler.
- `npm test`: 34 Testdateien, 319 Tests, alle bestanden
  (vorher 33 Dateien / 306 Tests; +13 neue Tests).
- `npm run build`: erfolgreich.
- Keine Versionsänderung, kein Commit, kein Push, kein Tag, kein Release.

**Offene Punkte**

- Die Bedienoberfläche für die Beitragspflicht folgt in WP5.
- Keine offenen fachlichen Punkte aus WP4.

### WP5 – Umsetzungsnotizen

**Umgesetzt**

- Neuer Bereich „Beitragspflicht an diesem Spieltag" ganz unten in der
  Spieltags-Detailansicht, direkt unterhalb von
  „Doppel-Shortleg-Abrechnung".
- Die Liste wird ausschließlich aus den vorhandenen `GameDayMember`-Snapshots
  des Spieltags abgeleitet. Angezeigt werden alle Snapshots, auch archivierte
  Mitglieder mit vorhandenem Option-A-Snapshot. Die Namen stammen aus
  `displayNameSnapshot`; später angelegte Mitglieder ohne Snapshot erscheinen
  nicht. Es werden keine Snapshots angelegt, gelöscht oder umbenannt.
- Pro Snapshot genau eine Checkbox. Angehakt entspricht `isLiable = true`,
  nicht angehakt `isLiable = false`. Archivierte Mitglieder sind zusätzlich
  mit „ehemaliges Mitglied" gekennzeichnet.
- Änderungen laufen über `applyUpdate` und damit über den bestehenden
  `ProfileSession.update`-Pfad und die WP4-Domain-Funktion
  `setGameDayMemberLiability`. Es gibt keine Geschäftslogik in der
  React-Komponente; nur Auswahl, Anzeige und Fehlerbehandlung.
- Die Checkbox zeigt während des Speicherns den gewählten Zustand
  (optimistisch) und ist für diesen einen Eintrag deaktiviert. Parallele
  Speichervorgänge werden über eine Promise-Warteschlange serialisiert, damit
  schnelle aufeinanderfolgende Änderungen nicht überschrieben oder vertauscht
  werden.
- Bei einem Speicherfehler wird der Eintrag wieder auf den tatsächlich
  gespeicherten Stand der Season zurückgesetzt und die verständliche
  Fehlermeldung über den bestehenden `role="alert"`-Hinweis angezeigt. Die
  Oberfläche täuscht keinen erfolgreichen Zustand vor.
- Die bestehende Read-only-Tabelle „Beitragspflicht je Mitglied" bleibt
  unverändert; die neue Sektion ergänzt sie nur um die Bearbeitung.
- Kleine, kompakte Checkbox-Liste in `src/styles.css`; Tastaturbedienung
  erfolgt über die nativen Checkboxen und Labels.

**Geänderte Dateien**

- `src/ui/pages/GameDaysPage.tsx`
- `src/ui/pages/GameDaysPage.test.tsx`
- `src/ui/layout/AppShell.test.tsx`
- `src/styles.css`
- `docs/PLAN_1.2.0.md`

**Prüfergebnis**

- `npx tsc --noEmit`: ohne Fehler.
- `npm test`: 34 Testdateien, 325 Tests, alle bestanden
  (vorher 34 Dateien / 319 Tests; +6 neue Tests).
- `npm run build`: erfolgreich.
- `git diff --check`: ohne Befund.
- Keine Domain-, Abrechnungs-, Schema- oder Persistenzänderung.
- Keine Versionsänderung, kein Commit, kein Push, kein Tag, kein Release.

**Offene Punkte**

- Die bestehende Read-only-Beitragspflicht-Tabelle bleibt bewusst erhalten.
- Aus WP5 gibt es keine offenen fachlichen Punkte; als Nächstes folgt WP6.

### WP6 – Umsetzungsnotizen

**Umgesetzt**

- Der Befund wurde bestätigt: In `src/ui/pages/PriceListPage.tsx` trug die
  Bereichszelle direkt `className="table-primary"` auf einem `<td>`.
- Die Zelle bleibt nun ein reguläres `<td>`; die Klasse `table-primary` liegt
  auf einem inneren `<span>`:
  `<td><span className="table-primary">…</span></td>`.
- Dadurch bleibt das normale Tabellenlayout erhalten. Es wurden keine
  globalen CSS-Regeln und keine anderen Tabellen geändert.
- Keine Änderung an Domain, Anwendung, Persistenz, Abrechnung oder Version.

**Geänderte Dateien**

- `src/ui/pages/PriceListPage.tsx`
- `src/ui/pages/PriceListPage.test.tsx`
- `docs/PLAN_1.2.0.md`

**Prüfergebnis**

- `npx tsc --noEmit`: ohne Fehler.
- `npm test`: 34 Testdateien, 326 Tests, alle bestanden
  (vorher 34 Dateien / 325 Tests; +1 gezielter Regressionstest).
- `npm run build`: erfolgreich.
- `git diff --check`: ohne Befund.
- Keine Versionsänderung, kein Commit, kein Push, kein Tag, kein Release.

**Offene Punkte**

- Aus WP6 gibt es keine offenen Punkte; als Nächstes folgt WP7.
- Die Rust-Persistenztests bleiben lokal nicht ausführbar (kein `cargo`/`cc`
  in der Umgebung); für WP6 nicht relevant.

### WP7 – Umsetzungsnotizen

**Geprüft**

- WP1–WP6 wurden im Zusammenhang geprüft:
  - Umbenennung läuft über den bestehenden `ProfileSession.update`-Pfad und
    lässt den Dateipfad unverändert.
  - Batch-Anlage erzeugt eigenständige Ereignisse mit korrekter
    Regelzuweisung; ID-Vergabe und `retained*`-Felder bleiben unberührt.
  - Batch-Doppel-Shortlegs mit denselben zwei Werfern erzeugen mehrere
    Ereignisse und werden einzeln abgerechnet.
  - Beitragspflicht wirkt ausschließlich auf die Abrechnung; Werferauswahl,
    Preiszuordnung und `retained*` bleiben unabhängig.
  - Die Preisbeibehaltung aus V1.1.0 bleibt wirksam, auch in Kombination mit
    Batch-Anlage, Beitragspflicht und Umbenennung.
- Neue gezielte Anwendungsregression in
  `src/application/__tests__/v12Regression.test.ts`: Umbenennung, Batch-
  Anlage, Beitragspflicht, Preisbeibehaltung, Speichern/Wiederöffnen,
  Statistik/Abrechnung und spätere vollständige Neuberechnung in einem
  durchgängigen Ablauf.
- Ergänzender PDF-Regressionstest in
  `src/application/__tests__/pdfExport.test.ts`: zwei Batch-Doppel-Shortlegs
  und die Beitragspflicht erscheinen korrekt im Spieltagsbericht.
- Die bestehenden V1.1.0-Tests für Preisbeibehaltung, Regelstrategien,
  Mitgliederlöschung und PDF bleiben unverändert grün. Es wurden keine
  fachlichen Regeln geändert.

**Technische Prüfung**

- `npx tsc --noEmit`: ohne Fehler.
- `npm test`: 35 Testdateien, 328 Tests, alle bestanden
  (vorher 34 Dateien / 326 Tests; +2 gezielte Regressionstests).
- `npm run build`: erfolgreich.
- `git diff --check`: ohne Befund.
- Rust-Persistenztests: Ausführung versucht mit
  `~/.cargo/bin/cargo test --manifest-path src-tauri/persistence-core/Cargo.toml`.
  Sie konnten **nicht** ausgeführt werden, weil kein C-Compiler (`cc`) im
  `PATH` ist (`error: linker 'cc' not found`). Es wird ausdrücklich nicht
  behauptet, dass die Rust-Tests erfolgreich gelaufen sind.
- GitHub-Actions-Workflow und Windows-Konfiguration geprüft:
  `windows-latest`, Node.js 22 mit npm-Cache, Rust `stable` mit Target
  `x86_64-pc-windows-msvc`, `npm ci`, `npm test`, Tauri-Build und
  NSIS-Artefakt sind mit dem aktuellen Stand kompatibel. Es waren keine
  Workflow-Änderungen erforderlich.
- Keine Schema-, Versions-, Commit-, Push-, Tag- oder Release-Änderung.

**Dokumentation**

- `README.md`: Abschnitt „Was ist neu in 1.2.0“, aktualisierte
  Bedienhinweise für Umbenennung und Batch-Anlage sowie ein eigener Abschnitt
  zur Beitragspflicht je Spieltag.
- `BUSINESS_RULES.md`: manuelle Beitragspflicht als ausdrücklich definierte
  Ausnahme ergänzt; Snapshot-Anzeige und Werferzulässigkeit dokumentiert.
- `DATA_MODEL.md`: `is_liable` als manuell änderbares Snapshot-Feld präzisiert,
  ohne Schemaänderung.
- `TEST_PLAN.md`: Fälle zur manuellen Beitragspflicht und zur erweiterten
  Unveränderlichkeits-Ausnahme ergänzt.
- `docs/PLAN_1.2.0.md`: WP7 abgeschlossen, Prüfergebnisse und manuelle
  Prüfliste aktualisiert.
- Kein separates `docs/WORKLOG_1.2.0.md` angelegt; die Umsetzungsnotizen in
  diesem Plan enthalten den vollständigen WP1–WP7-Stand.

**Geänderte Dateien**

- `src/application/__tests__/v12Regression.test.ts` (neu)
- `src/application/__tests__/pdfExport.test.ts`
- `README.md`
- `BUSINESS_RULES.md`
- `DATA_MODEL.md`
- `TEST_PLAN.md`
- `docs/PLAN_1.2.0.md`

**Offene Punkte und Einschränkungen**

- Rust-Persistenztests sind lokal nicht ausführbar (fehlender C-Compiler);
  die CI/Tauri-Toolchain bleibt dafür maßgeblich.
- Der Windows-Laufzeittest auf echter Hardware bleibt ein manueller
  Abnahmeschritt; die Prüfliste steht in Abschnitt 10 dieses Plans.
- Die Release-Vorbereitung ist abgeschlossen: Die Version ist in
  `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`, `src-tauri/persistence-core/Cargo.toml` und den
  Cargo-Lockdateien konsistent auf `1.2.0` gesetzt. Die zuvor veralteten
  Dokumente (`BUILD_WINDOWS.md`, `README_DEVELOPER.md`,
  `KNOWN_LIMITATIONS.md`, `OPEN_POINTS.md`, `PROJECT_OVERVIEW.md`,
  `TECHNICAL_REQUIREMENTS.md`, `README_START_HIER.md`) wurden aktualisiert.
  Commit, Tag und Release stehen noch aus.

## 1. Ziel und Abgrenzung

Dieser Plan beschreibt die technische Umsetzung von Highlightkasse 1.2.0 mit
den vier geplanten Funktionsblöcken:

1. Eine bestehende Mannschaft nachträglich umbenennen.
2. Mehrere Highlights in einem Vorgang anlegen (`Anzahl`, Standard 1),
   einschließlich mehrerer eigenständiger Doppel-Shortlegs.
3. Das Tabellenlayout der Preisliste korrigieren.
4. Die Beitragspflicht je Mitglied für jeden Spieltag individuell und
   dauerhaft einstellbar machen.

**Nicht Bestandteil dieses Schritts sind:**

- Quellcodeänderungen,
- Änderungen an bestehenden Dateien außer dieser Planungsdatei,
- Versionssprung, Commit, Push, Tag oder Release.

## 2. Ausgangslage und Prüfergebnis

### 2.1 Git- und Prüfstand

- Branch: `main`
- Letzter Commit: `29264ff` (`chore: bump version to 1.1.0`)
- Arbeitsbaum vor der Planung: sauber
- TypeScript-Prüfung: `npx tsc --noEmit` ohne Fehler
- Testsuite: 31 Testdateien, 280 Tests, alle bestanden
- Die V1.1.0-Funktionen, insbesondere Preisbeibehaltung, sind freigegeben und
  dürfen nicht verändert werden.

### 2.2 Architekturüberblick

Die Anwendung ist bereits sauber geschichtet:

- **Domain** (`src/domain`): unveränderliche Saison-Fassade, Preisregeln,
  Snapshots, Abrechnung, Statistik, Vorschauen.
- **Application** (`src/application`): `ProfileSession`, Gateways, Workflows.
- **UI** (`src/ui`): React-Seiten und Dialoge; jede Änderung läuft über
  `applyUpdate` und wird sofort gespeichert.
- **Persistenz** (`src-tauri/persistence-core`): SQLite-Schema V2,
  vollständiges Ersetzen der Saison in einer Transaktion.

### 2.3 Zentrale Erkenntnis: Beitragspflicht ist bereits modelliert

`GameDayMember` enthält bereits:

```ts
{
  gameDayId: number;
  memberId: number;
  isLiable: boolean;
  displayNameSnapshot: string;
  createdAt: string;
}
```

Die Datenbank hat die Spalte `game_day_member.is_liable` bereits seit
Schema V1. Die Abrechnung filtert in `calculateEventBilling` bereits:

```ts
snapshots.filter(
  (snapshot) => snapshot.gameDayId === gameDay.id && snapshot.isLiable
)
```

Damit sind die fachlichen Fälle der individuellen Beitragspflicht im
Berechnungskern bereits angelegt:

- Nicht beitragspflichtige Mitglieder zahlen nie etwas.
- Sie dürfen trotzdem als Werfer auftreten; `assertThrowerEligible` prüft nur
  den Mitgliedsstatus, nicht `isLiable`.
- Bei Doppel-Shortleg Option B zahlt jeder beitragspflichtige Werfer einzeln
  die aufgerundete Hälfte; nicht beitragspflichtige Werfer fallen aus der
  Beitragsmenge heraus.
- Die Rundung bleibt `roundHalfUpCents` und damit unverändert.

**Folge:** Für die individuelle Beitragspflicht ist voraussichtlich **keine
Schemaänderung und keine Migration** nötig. Es fehlen die Domain-Mutation und
die Bedienoberfläche.

### 2.4 Zentrale Erkenntnis: Preislistenfehler ist ein Markupfehler

In `src/ui/pages/PriceListPage.tsx` wird die erste Tabellenzelle so gerendert:

```tsx
<td className="table-primary">{formatRange(rule)}</td>
```

`table-primary` ist in `src/styles.css` jedoch als `display: block`
definiert. Ein `<td>` mit `display: block` verlässt den regulären
Tabellenlayout-Kontext. Dadurch können Zeilentrenner und Spaltenlinien bei
mehreren Zeilen versetzt wirken. Alle anderen Tabellen verwenden
`table-primary` auf einem `<span>` innerhalb der Zelle und sind deshalb
korrekt.

**Korrektur:** Nur dieses Markup ändern:

```tsx
<td>
  <span className="table-primary">{formatRange(rule)}</span>
</td>
```

Keine globale Tabellen-CSS-Änderung, damit andere Tabellen unangetastet
bleiben.

### 2.5 Auswirkungen auf Abrechnung, Statistik und Exporte

| Bereich | Verhalten bei individueller Beitragspflicht | Änderungsbedarf |
| --- | --- | --- |
| `calculateEventBilling` | filtert bereits auf `isLiable` | nein |
| `calculateGameDayBilling` | Summen je Mitglied aus gefilterten Beiträgen | nein |
| `calculateSeasonBilling` | aggregiert Spieltags-Soll | nein |
| `calculateSeasonOverview` | nutzt Billing/Statistik | nein |
| `calculateHighlightStatistics` | zählt Werfer unabhängig von `isLiable` | nein |
| `calculateMemberStatistics` | zählt Werfer unabhängig von `isLiable` | nein |
| `calculateRuleStatistics` | preisbezogen, nicht beitragspflichtbezogen | nein |
| Vorschauen (`preview*`) | verwenden Billing bzw. Snapshots | nein |
| PDF-Spieltagsbericht | zeigt `beitragspflichtig`/`nicht beitragspflichtig` bereits an | nein |
| UI-Summary „Beitragspflichtige“ | zählt bereits `isLiable` | nein |
| UI-Tabelle „Beitragspflicht je Mitglied“ | zeigt Status und Soll bereits an | nein |

Die Statistik zählt ein Doppel-Shortleg weiterhin als **ein Ereignis**, auch
wenn es zwei Werfer hat. Bei einer Anzahl von 2 entstehen zwei Ereignisse und
damit zwei Doppel-Shortlegs.

## 3. Fachliche Annahmen und offene Punkte

Diese Punkte sollten mit der Freigabe bestätigt werden. Sie sind im Plan
bewusst konservativ gewählt, damit V1.1.0 nicht beschädigt wird.

### 3.1 Angezeigte Mitglieder im neuen Beitragspflicht-Bereich

**Empfehlung:** Der neue Bereich zeigt die `GameDayMember`-Snapshots des
geöffneten Spieltags. Das sind die für diesen Spieltag regulär angelegten
Mitglieder. Archivierte Mitglieder mit Austrittsoption A bleiben enthalten,
weil sie laut bestehender Fachlogik beitragspflichtig sind.

**Begründung:** `BUSINESS_RULES.md` (2.2.6) legt ausdrücklich fest, dass neu
angelegte Mitglieder nicht automatisch in bereits angelegte Spieltage
aufgenommen werden. Sie dürfen dort werfen, gehören aber nicht zum
Beitragspflichten-Snapshot. Würde man stattdessen alle aktuell aktiven
Mitglieder einblenden und standardmäßig aktivieren, würden bestehende
Spieltage nachträglich neue Beitragspflichtige erhalten. Das wäre eine
fachliche Änderung gegenüber V1.1.0.

**Alternative, nur mit ausdrücklicher Freigabe:** Alle aktuell aktiven
Mitglieder anzeigen und beim Aktivieren fehlende Snapshots anlegen. Das
ändert die bestehende Snapshot-Semantik und benötigt zusätzliche Regeln für
später angelegte Mitglieder.

### 3.2 „Keiner beitragspflichtig: Keiner zahlt“

Die vier genannten Fälle beziehen sich auf die **beiden Werfer** eines
Doppel-Shortlegs. Nicht-Werfer, die beitragspflichtig sind, zahlen weiterhin
den vollen Preis. Das entspricht `BUSINESS_RULES.md` 5.5:

- beide Werfer nicht beitragspflichtig: `N × p` durch die übrigen
  Beitragspflichtigen.

Falls „Keiner zahlt“ wörtlich bedeuten soll, dass das gesamte Ereignis keinen
Beitrag erzeugt, wäre das eine neue fachliche Regel und müsste separat
entschieden werden.

### 3.3 Archivierung Option A

Die bestehende Regel bleibt unverändert: Archivierung mit Option A setzt die
Beitragspflicht für alle bestehenden Spieltage auf `true` und kann damit eine
zuvor manuell gesetzte Abwahl überschreiben. Das ist bestehende V1.1.0-
Semantik und wird nicht stillschweigend geändert.

### 3.4 Umbenennen

Umbenannt wird der **interne Profil-/Mannschaftsname** in
`team_profile.profile_name`. Der Pfad der `.hkc`-Datei und der Dateiname
bleiben unverändert. Neue PDF-Exporte verwenden den neuen Namen.

### 3.5 Anzahl-Grenze

Die Anzahl muss eine positive ganze Zahl sein. Es wird keine willkürliche
Obergrenze eingeführt; die UI validiert `>= 1` und ganzzahlig. Bei Bedarf kann
später eine Produktgrenze ergänzt werden.

## 4. Datenmodell, Schema und Migration

### 4.1 Keine Schemaänderung

Für 1.2.0 ist **keine neue Schema-Version** und **keine Migration**
erforderlich:

- `team_profile.profile_name` existiert bereits.
- `game_day_member.is_liable` existiert bereits.
- Mehrere Highlights sind bereits mehrere Zeilen in `highlight_event`.
- Es werden keine neuen Tabellen, Spalten oder Indizes benötigt.

`CURRENT_SCHEMA_VERSION` bleibt `2`. Bestehende V1-Dateien werden weiterhin
über die vorhandene Migration V1 → V2 geöffnet. V2-Dateien aus 1.1.0 bleiben
unverändert lesbar.

### 4.2 Bedeutung von `is_liable` in 1.2.0

`is_liable` wird von einem rein historisch abgeleiteten Snapshot-Wert zu einem
Wert, der für den jeweiligen Spieltag auch manuell geändert werden kann.
Default bleibt `true`:

- neue Spieltage: alle übernommenen Mitglieder `true`,
- bestehende V1.1.0-Dateien: alle vorhandenen Werte bleiben unverändert,
- nur explizite Abwahlen werden als `false` gespeichert.

### 4.3 Persistenz

`ProfileSession.update` speichert die vollständige Saison über
`gateway.saveSeason`. Der Rust-Repository-Code schreibt
`game_day_member.is_liable` bereits mit. Es sind keine neuen Tauri-Kommandos
erforderlich.

## 5. Domain- und Application-Layer-Änderungen

### 5.1 Mannschaft umbenennen

Neue reine Domain-Funktion, vorzugsweise in `src/domain/season.ts`:

```ts
export function renameTeamProfile(
  season: Season,
  profileName: string,
  now = new Date().toISOString()
): Season
```

Anforderungen:

- Eingabe trimmen.
- Leere Eingabe mit `DomainError("INVALID_INPUT", "Der Profilname ist Pflicht.")`
  ablehnen.
- `profile.profileName` ersetzen.
- `profile.updatedAt` auf `now` setzen.
- `id`, `seasonLabel`, `currency`, `defaultDoubleBillingMode` und `createdAt`
  unverändert lassen.
- Neue Saison zurückgeben; keine Mutation.

`ProfileSession.update` speichert die Änderung sofort und aktualisiert über
`refreshInfo` auch `ProfileSession.info`. Es ist keine Änderung am
`ProfileGateway` nötig.

### 5.2 Mehrere Highlights anlegen

Neue Batch-Fassade in `src/domain/season.ts`:

```ts
export interface AddHighlightsInput {
  gameDayId: number;
  category: Category;
  eventType: EventType;
  numericValue: number;
  throwerMemberIds: readonly number[];
  count: number;
}

export function addHighlights(
  season: Season,
  input: AddHighlightsInput
): Season
```

Umsetzungsempfehlung:

1. `count` mit `Number.isSafeInteger(count) && count >= 1` validieren.
2. Spieltag über die bestehende Prüfung auflösen.
3. Bei `eventType === "double"` die bestehende
   `addDoubleShortleg`-Funktion verwenden; bei `"single"` die bestehende
   `addSingleHighlight`-Funktion.
4. In einer Schleife `count` Ereignisse anlegen, sodass `nextId` jeweils eine
   neue ID vergibt.
5. Die bestehenden Einzel-Funktionen unverändert lassen; die Batch-Fassade
   delegiert nur.
6. Bei einem Fehler während der Schleife wird die Ausnahme weitergereicht.
   Da `ProfileSession.update` erst nach erfolgreicher Mutation speichert,
   entsteht kein teilweise gespeicherter Batch.

Eigenschaften:

- Jedes Ereignis ist ein eigener `HighlightEvent`-Datensatz.
- Bei Doppel-Shortlegs werden für jedes Ereignis dieselben beiden Werfer
  verwendet, aber als eigenständige Ereignisse gespeichert.
- IDs sind eindeutig; Zeitstempel dürfen identisch sein, die ID ist das
  maßgebliche Unterscheidungsmerkmal.
- Die Preiszuordnung erfolgt pro Ereignis über
  `assignRuleForNewHighlight`, also wie bei einer Einzelanlage.
- Bestehende `retained*`-Felder anderer Highlights werden nicht berührt.

### 5.3 Beitragspflicht je Spieltag ändern

Neue Mutation, vorzugsweise als kleine Funktion in `src/domain/gameDays.ts`
und Fassade in `src/domain/season.ts`:

```ts
export function setGameDayMemberLiability(
  season: Season,
  gameDayId: number,
  memberId: number,
  isLiable: boolean
): Season
```

Anforderungen:

- Spieltag muss existieren, sonst `NOT_FOUND`.
- Mitglied muss existieren, sonst `NOT_FOUND`.
- Für dieses Spieltag/Mitglied muss ein Snapshot existieren, sonst
  `NOT_FOUND` (keine implizite Neuanlage).
- Nur den einen Snapshot ersetzen; `displayNameSnapshot` und `createdAt`
  bleiben unverändert.
- Andere Spieltage und andere Mitglieder bleiben unverändert.
- `isLiable` darf für aktive und archivierte Snapshot-Mitglieder gesetzt
  werden.
- Keine Änderung an Highlights, Preisregeln oder `retained*`-Feldern.

Optional kann zusätzlich eine Mengenfunktion für spätere
„Alle auswählen/abwählen“-Bedienung ergänzt werden. Für 1.2.0 reicht die
Einzelmutation.

### 5.4 Keine Änderung an der Abrechnungsformel

`contributionForMember` und `roundHalfUpCents` bleiben unverändert. Die
gewünschten Fälle werden durch die vorhandene Filterung auf `isLiable`
abgedeckt. Es werden lediglich Regressionstests ergänzt.

## 6. UI-Änderungen

### 6.1 Mannschaft umbenennen

Ort: Topbar in `src/ui/layout/AppShell.tsx`.

- Neben dem Profilnamen eine Aktion „Mannschaft umbenennen“ anbieten.
- Dialog mit vorausgefülltem Feld „Mannschaftsname“.
- Validierung: nicht leer, getrimmt.
- Speichern über `applyUpdate((current) => renameTeamProfile(current, name))`.
- Nach Erfolg Topbar automatisch aktualisieren (durch neuen `season`-State).
- `App.tsx` über die Umbenennung informieren, damit der Eintrag in der
  Liste „Zuletzt verwendete Profile“ den neuen Namen erhält.
- Kein Datei-Umbenennen, kein Pfadwechsel.

### 6.2 Anzahl im Dialog „Highlight hinzufügen“

Ort: `src/ui/pages/GameDaysPage.tsx`, Komponente `HighlightFormDialog`.

- Nur im Modus `add` ein Feld „Anzahl“ ganz unten im Formular anzeigen.
- Standardwert `1`; Eingabe ganzzahlig, `>= 1`.
- Beschriftung und Hinweis:
  - „Anzahl“
  - „Bei mehr als 1 werden entsprechend viele eigenständige Ereignisse
    angelegt. Bei Doppel-Shortlegs entstehen mehrere eigenständige
    Doppel-Shortlegs mit denselben Werfern.“
- Im Modus `edit` bleibt das Feld ausgeblendet; die bestehende
  Einzelbearbeitung wird nicht verändert.
- Beim Absenden `addHighlights` mit `count` aufrufen.
- Bei ungültiger Anzahl verständliche Fehlermeldung im Dialog, kein Speichern.

`HighlightFormValues` wird um `count: number` erweitert. `handleAddHighlight`
übergibt die Anzahl an die Domain-Fassade.

### 6.3 Individuelle Beitragspflicht je Spieltag

Ort: `src/ui/pages/GameDaysPage.tsx`, Detailansicht.

- Neuer Bereich **unterhalb** von „Doppel-Shortleg-Abrechnung“.
- Überschrift z. B. „Beitragspflicht an diesem Spieltag“.
- Ein Hinweis erklärt:
  - Auswahl gilt nur für diesen Spieltag.
  - Abgewählte Mitglieder zahlen an diesem Spieltag keinen Beitrag.
  - Sie dürfen weiterhin Highlights werfen.
  - Später angelegte Mitglieder sind, wie bisher, nicht automatisch im
    Snapshot dieses Spieltags.
- Anzeige aller `daySnapshots` des Spieltags, sortiert wie die bestehende
  Beitragstabelle.
- Pro Mitglied eine Checkbox, standardmäßig entsprechend `isLiable`
  ausgewählt.
- Archivierte Snapshot-Mitglieder mit „ehemaliges Mitglied“ kennzeichnen.
- `onChange` ruft
  `applyUpdate((current) => setGameDayMemberLiability(current, gameDay.id, memberId, checked))`
  auf.
- Bei Speicherfehler bleibt der bisherige Stand erhalten; die bestehende
  Fehleranzeige (`actionError`) wird genutzt.
- Die bestehende Tabelle „Beitragspflicht je Mitglied“ bleibt als
  Read-only-Sollübersicht erhalten und aktualisiert sich automatisch.
- Summary „Beitragspflichtige“ und alle Sollbeträge aktualisieren sich durch
  die zentrale Berechnung automatisch.
- Keine Filterung der Werferauswahl nach `isLiable`; die bestehende
  Werferberechtigung bleibt unverändert.

### 6.4 Preislisten-Tabellenlayout

Ort: `src/ui/pages/PriceListPage.tsx`.

- `<td className="table-primary">` durch
  `<td><span className="table-primary">…</span></td>` ersetzen.
- Keine Änderung an `src/styles.css` nötig.
- Keine Änderung an anderen Tabellen.
- Optional einen kleinen Regressionstest ergänzen, der prüft, dass die
  Bereichszelle ein `<td>` mit verschachteltem `<span class="table-primary">`
  ist und kein `td.table-primary` mehr existiert.

## 7. Rückwärtskompatibilität und Migration

### 7.1 `.hkc`-Dateien

- Schema bleibt V2.
- V1-Dateien werden unverändert über die bestehende Migration geöffnet.
- V2-Dateien aus 1.1.0 werden ohne Migration geöffnet.
- Neue 1.2.0-Dateien enthalten keine neuen Felder; sie unterscheiden sich
  nur durch geänderte `is_liable`-Werte und mehrere Highlight-Zeilen.
- Eine 1.1.0-Anwendung würde `is_liable = false` bereits in der Abrechnung
  berücksichtigen, auch wenn sie die neue Checkbox-Oberfläche nicht kennt.
  Das ist unkritisch.

### 7.2 Preisbeibehaltung aus V1.1.0

- Batch-Anlage verwendet `assignRuleForNewHighlight` und nicht
  `recalculateHighlights`.
- Bestehende `retained*`-Felder werden weder gelesen noch verändert.
- Die Beitragspflicht ändert nur die Empfängermenge, nicht den aufgelösten
  Preis.
- Regressionstests stellen sicher, dass ein beibehaltenes Highlight nach
  Batch-Anlage und nach Liability-Änderungen unverändert bleibt.

### 7.3 Versionsstand

Die Umsetzung von WP1–WP7 erfolgte ohne Versionsänderung. Im anschließenden
Release-Arbeitspaket wurde die technische Version konsistent auf `1.2.0`
gesetzt. Commit, Tag `v1.2.0` und GitHub-Release erfolgen erst nach
ausdrücklicher Freigabe.

## 8. Arbeitspakete

Die Reihenfolge berücksichtigt Abhängigkeiten. WP1, WP2, WP4 und WP6 sind
inhaltlich unabhängig; empfohlen wird die untenstehende sequenzielle
Abarbeitung mit Zwischenprüfung.

| WP | Inhalt | Abhängigkeit |
| --- | --- | --- |
| WP1 | Mannschaft umbenennen | keine |
| WP2 | Batch-Anlage in der Domain | keine |
| WP3 | Anzahl-Feld in der Highlight-UI | WP2 |
| WP4 | Beitragspflicht-Fachlogik | keine |
| WP5 | Beitragspflicht-UI | WP4 |
| WP6 | Preislistenlayout | keine |
| WP7 | Regression, Doku, Abschlussprüfung | WP1–WP6 |

---

### WP1 – Mannschaft umbenennen

**Umfang**

- Domain-Funktion `renameTeamProfile`.
- Topbar-Aktion und Dialog in `AppShell`.
- Aktualisierung der zuletzt verwendeten Profile in `App`.
- Tests für Domain, UI und Persistenz.

**Betroffene Dateien/Module**

- `src/domain/season.ts`
- `src/domain/index.ts` (nur falls explizite Exporte ergänzt werden)
- `src/ui/layout/AppShell.tsx`
- `src/App.tsx`
- `src/ui/layout/AppShell.test.tsx`
- `src/ui/App.test.tsx`
- ggf. `src/styles.css` nur für die neue Topbar-Aktion
- `src/domain/__tests__/` (neue oder bestehende Season-Tests)

**Risiken**

- `ProfileSession.info` könnte nach dem Speichern veraltet sein; wird bereits
  durch `refreshInfo` aktualisiert.
- Die Recent-Liste könnte den alten Namen anzeigen; deshalb explizite
  Aktualisierung in `App`.
- Es darf keine Datei umbenannt oder verschoben werden.
- Leere Namen müssen zuverlässig abgelehnt werden.

**Abnahmekriterien**

- Eine bestehende Mannschaft kann über die Topbar umbenannt werden.
- Der neue Name erscheint sofort in der Topbar.
- Der neue Name wird in der `.hkc`-Datei gespeichert und nach Schließen und
  erneutem Öffnen angezeigt.
- Der Pfad der `.hkc`-Datei bleibt unverändert.
- Die Recent-Liste zeigt nach dem Umbenennen den neuen Namen.
- Leere oder nur aus Leerzeichen bestehende Namen werden abgelehnt.
- `updatedAt` wird aktualisiert; alle anderen Profilfelder bleiben erhalten.
- Bestehende Tests bleiben grün.

---

### WP2 – Batch-Anlage in der Domain

**Umfang**

- Neue Batch-Fassade `addHighlights`.
- Validierung der Anzahl.
- Wiederverwendung der bestehenden Einzel-/Doppel-Erzeugung.
- Tests für Einzel-, Doppel- und gemischte Batch-Fälle.

**Betroffene Dateien/Module**

- `src/domain/season.ts`
- `src/domain/index.ts` (Export des neuen Input-Typs)
- `src/domain/__tests__/highlights.test.ts` oder neue
  `src/domain/__tests__/highlightBatch.test.ts`
- ggf. `src/domain/__tests__/billing.test.ts`,
  `src/domain/__tests__/statistics.test.ts`

**Risiken**

- Doppel-Shortlegs dürfen nicht als zwei Einzel-Shortlegs entstehen.
- IDs müssen eindeutig sein.
- Eine ungültige Anzahl darf keine Teilmenge anlegen.
- Bestehende beibehaltene Preise dürfen nicht verändert werden.
- Zeitstempel können identisch sein; das ist zulässig, solange die IDs
  eindeutig sind.

**Abnahmekriterien**

- `count = 1` verhält sich fachlich wie eine bestehende Einzelanlage.
- `count = 3` erzeugt drei eigenständige Ereignisse mit drei IDs.
- `count = 2` bei Doppel-Shortleg erzeugt zwei eigenständige
  Doppel-Shortleg-Ereignisse mit denselben beiden Werfern.
- Jedes Ereignis wird in Billing und Statistik separat gezählt.
- `0`, negative Werte, Fließkommazahlen und `NaN` werden mit
  `INVALID_INPUT` abgelehnt.
- Ein bestehendes Highlight mit `retained*`-Daten bleibt unverändert.
- Keine Änderung an Preisregeln oder bestehenden Highlights.

---

### WP3 – Anzahl-Feld in der Highlight-UI

**Umfang**

- Feld „Anzahl“ im Dialog „Highlight hinzufügen“.
- Übergabe an `addHighlights`.
- Validierung und Hinweistext.
- Tests für Einzel- und Doppel-Batches.

**Betroffene Dateien/Module**

- `src/ui/pages/GameDaysPage.tsx`
- `src/ui/pages/GameDaysPage.test.tsx`

**Risiken**

- Das Feld darf im Bearbeiten-Dialog nicht erscheinen.
- Die bestehende Dialogvalidierung für Wert und Werfer darf nicht umgangen
  werden.
- Bei Doppel-Shortleg müssen beide Werfer weiterhin verschieden sein.
- Bei Anzahl > 1 müssen alle Ereignisse mit derselben Preisregel und denselben
  Werfern angelegt werden.
- Die Ereignisliste und die Summary müssen nach dem Speichern automatisch
  aktualisiert werden.

**Abnahmekriterien**

- Das Feld „Anzahl“ ist im Hinzufügen-Dialog ganz unten sichtbar.
- Standardwert ist `1`.
- Bei Anzahl 2 werden zwei Ereignisse angelegt und in der Ereignisliste
  angezeigt.
- Bei Shortleg + Doppel-Shortleg + Anzahl 2 entstehen zwei eigenständige
  Doppel-Shortleg-Ereignisse mit denselben Werfern.
- Die Statistik „Doppel-Shortlegs“ erhöht sich um 2.
- Die Abrechnung berücksichtigt beide Ereignisse separat.
- Ungültige Anzahl zeigt eine verständliche Fehlermeldung und speichert
  nicht.
- Im Bearbeiten-Dialog bleibt das Feld ausgeblendet.

---

### WP4 – Beitragspflicht-Fachlogik

**Umfang**

- Domain-Mutation zum Setzen von `isLiable` für einen Spieltag und ein
  Mitglied.
- Tests für Default, Abwahl, Wiederauswahl, andere Spieltage und Billing.

**Betroffene Dateien/Module**

- `src/domain/gameDays.ts`
- `src/domain/season.ts`
- `src/domain/index.ts`
- `src/domain/__tests__/gameDayAdministration.test.ts`
- `src/domain/__tests__/billing.test.ts`
- `src/domain/__tests__/members.test.ts`

**Risiken**

- Kein Snapshot vorhanden: keine implizite Neuanlage, klarer Fehler.
- Andere Spieltage dürfen nicht verändert werden.
- Archivierte Mitglieder müssen toggelbar bleiben, sofern sie im Snapshot
  sind.
- `displayNameSnapshot` und `createdAt` dürfen nicht verändert werden.
- Archivierung Option A behält ihre bestehende Überschreibungsregel.
- Es darf keine neue Schema-Migration nötig werden.

**Abnahmekriterien**

- Neue Spieltage haben weiterhin für alle übernommenen Mitglieder
  `isLiable = true`.
- Eine Abwahl setzt genau einen Snapshot auf `false`.
- Die Abwahl eines Mitglieds für Spieltag 1 lässt Spieltag 2 unverändert.
- Ein abgewähltes Mitglied kann weiterhin als Werfer erfasst werden.
- Ein abgewähltes Mitglied erzeugt keinen Beitrag.
- Bei Doppel-Shortleg Option B gilt:
  - beide Werfer beitragspflichtig: beide zahlen die Hälfte,
  - nur Werfer A beitragspflichtig: nur A zahlt die Hälfte,
  - nur Werfer B beitragspflichtig: nur B zahlt die Hälfte,
  - keiner der Werfer beitragspflichtig: keiner der Werfer zahlt; die
    übrigen Beitragspflichtigen zahlen den vollen Preis.
- Die Rundung bleibt pro Person und unverändert.
- Unbekannter Spieltag/Mitarbeiter/Snapshot führt zu `NOT_FOUND`.
- Bestehende V1.1.0-Tests bleiben unverändert grün.

---

### WP5 – Beitragspflicht-UI

**Umfang**

- Neuer Bereich unterhalb der Doppel-Shortleg-Abrechnungsoption.
- Checkboxen für alle Snapshot-Mitglieder.
- Sofortiges Speichern über `applyUpdate`.
- Tests für Reihenfolge, Default, Abwahl, Solländerung, Persistenz und
  andere Spieltage.

**Betroffene Dateien/Module**

- `src/ui/pages/GameDaysPage.tsx`
- `src/ui/pages/GameDaysPage.test.tsx`
- ggf. `src/styles.css` für eine kleine Checkbox-Liste
- `src/ui/layout/AppShell.test.tsx` für Persistenz

**Risiken**

- Doppelte Anzeige von Beitragspflicht in bestehender Tabelle und neuem
  Bereich; die bestehende Tabelle bleibt bewusst Read-only.
- Schnelle Klicks während eines laufenden Speichervorgangs können zu
  überholten Ständen führen. Für 1.2.0 wird das bestehende
  `applyUpdate`-Verhalten genutzt; bei Bedarf können die Checkboxen während
  des Speicherns deaktiviert werden.
- Die neue Sektion muss unterhalb der Doppel-Shortleg-Option stehen.
- Spätere Mitglieder ohne Snapshot dürfen nicht versehentlich als
  beitragspflichtig erscheinen.
- Fehler beim Speichern dürfen die UI nicht in einen falschen Zustand
  bringen.

**Abnahmekriterien**

- Die Detailansicht zeigt am Ende den Bereich „Beitragspflicht an diesem
  Spieltag“.
- Alle Snapshot-Mitglieder werden mit Checkbox angezeigt.
- Standardmäßig sind alle vorhandenen `true`-Werte ausgewählt; bestehende
  `false`-Werte bleiben abgewählt.
- Eine Abwahl speichert sofort und reduziert das Soll des Mitglieds.
- Die Summary „Beitragspflichtige“ aktualisiert sich.
- Beim erneuten Öffnen bleibt die Auswahl erhalten.
- An einem anderen Spieltag bleibt die Auswahl unverändert.
- Ein abgewähltes Mitglied bleibt in der Werferauswahl verfügbar.
- Ein abgewähltes Mitglied kann ein Highlight werfen, ohne selbst zu zahlen.
- Die bestehende Reihenfolge der Detailbereiche wird um den neuen Bereich
  am Ende ergänzt.

---

### WP6 – Preislistenlayout korrigieren

**Umfang**

- Korrektur des `td.table-primary`-Markups.
- Regressionstest.
- Manuelle Sichtprüfung mit mehreren Regeln.

**Betroffene Dateien/Module**

- `src/ui/pages/PriceListPage.tsx`
- `src/ui/pages/PriceListPage.test.tsx`

**Risiken**

- Eine globale CSS-Änderung könnte andere Tabellen beeinflussen; deshalb
  ausdrücklich nicht vorgesehen.
- Die Korrektur darf keine fachlichen Preislistenfunktionen verändern.
- Bei mehreren Regeln muss die Tabelle weiterhin horizontal scrollbar
  bleiben, falls nötig.

**Abnahmekriterien**

- Kein `<td className="table-primary">` mehr in der Preisliste.
- Die Bereichszelle enthält ein `<span className="table-primary">`.
- Zeilentrenner und Spaltenlinien sind bei mehreren Einträgen korrekt
  ausgerichtet.
- Andere Tabellen (Mitglieder, Spieltage, Übersicht) bleiben unverändert.
- Alle bestehenden Preislisten-Tests bleiben grün.

---

### WP7 – Regression, Dokumentation und Abschlussprüfung

**Umfang**

- Vollständige Test- und Build-Prüfung.
- Gezielte Regressionstests für Preisbeibehaltung, PDF und Statistik.
- Dokumentation aktualisieren.
- Manuelle Prüfliste.

**Betroffene Dateien/Module**

- `BUSINESS_RULES.md` (manuelle Beitragspflicht je Spieltag, Batch-Anlage)
- `DATA_MODEL.md` (keine Schemaänderung; `is_liable` nun manuell änderbar)
- `README.md`, `TEST_PLAN.md`
- `src/application/__tests__/v12Regression.test.ts` (neuer
  Anwendungsregressionstest)
- `src/application/__tests__/pdfExport.test.ts` (PDF-Regression für Batch und
  Beitragspflicht)
- `docs/PLAN_1.2.0.md` (dieser Plan)
- Kein separates `docs/WORKLOG_1.2.0.md`; die Umsetzungsnotizen stehen in
  diesem Plan.

**Risiken**

- Dokumentation könnte die neue Snapshot-Veränderbarkeit nicht erwähnen.
- Versions- und Schemaangaben könnten versehentlich verändert werden.
- Rust-Tests sind lokal ggf. nur mit einem temporären `cc`-Wrapper
  ausführbar; das ist eine Umgebungsbesonderheit und keine
  Repository-Änderung.
- Der vollständige Tauri-Build ist unter Fedora wegen fehlender GUI-
  Bibliotheken nicht möglich; der Windows-Build läuft über GitHub Actions.

**Abnahmekriterien**

- `npx tsc --noEmit` ohne Fehler.
- `npm test` vollständig grün (mehr als 280 Tests).
- `npm run build` erfolgreich.
- Rust-Persistenztests unverändert grün, sofern die lokale Toolchain
  verfügbar ist.
- Keine Schema-Versionsänderung.
- Keine Versionsänderung vor dem Release-Arbeitspaket.
- Preisbeibehaltung aus V1.1.0 nachweislich unverändert.
- PDF-Exporte zeigen weiterhin die korrekte Beitragspflicht und alle
  Batch-Ereignisse.
- Manuelle Sichtprüfung der Preisliste mit mindestens fünf Regeln.

## 9. Testmatrix

| Testbereich | WP | Inhalt |
| --- | --- | --- |
| Domain Season | WP1 | Profilname trimmen, ablehnen, `updatedAt`, andere Felder unverändert |
| UI AppShell | WP1 | Dialog, Speichern, Topbar-Aktualisierung, Gateway-Aufruf |
| UI App | WP1 | Recent-Liste nach Umbenennung, Schließen/Öffnen |
| Domain Highlights | WP2 | Batch 1/2/3, Einzel/Double, IDs, ungültige Anzahl |
| Domain Billing/Statistik | WP2 | Jedes Batch-Ereignis separat, Doppel zählt als ein Ereignis |
| Domain Retention | WP2 | Beibehaltene Preise bleiben unberührt |
| UI GameDays | WP3 | Anzahl-Feld default 1, Batch-Erzeugung, Bearbeiten ohne Feld |
| Domain GameDays | WP4 | `isLiable` setzen, Default, andere Spieltage, Fehlerfälle |
| Domain Billing | WP4 | Vier Doppel-Shortleg-Fälle, Rundung, Nicht-Werfer |
| UI GameDays | WP5 | Checkbox-Bereich, Solländerung, Persistenz, anderer Spieltag |
| UI AppShell | WP5 | Checkbox-Speicherung über `ProfileSession` |
| UI PriceList | WP6 | Kein `td.table-primary`, Markup-Regression |
| PDF/FullFlow | WP7 | PDF nach Batch und Liability-Änderung, kein Retained-Verlust |

## 10. Manuelle Prüfliste vor Abnahme

Für die spätere Windows-Abnahme:

1. Teamprofil umbenennen, Profil schließen und erneut öffnen; Name in
   Kopfzeile und Verlaufsliste sowie unveränderten Dateipfad prüfen.
2. Mehrere Highscores mit Anzahl 2 anlegen; beide eigenständigen Ereignisse
   und ihre Preisregelzuordnung prüfen.
3. Mehrere Doppel-Shortlegs mit Anzahl 2 und denselben zwei Werfern anlegen;
   beide Ereignisse, beide Werfer und die Statistik prüfen.
4. Ungültige Anzahl eingeben (0, negativ, Dezimalzahl, Text); verständliche
   Fehlermeldung und unveränderte Daten prüfen.
5. Beitragspflicht eines Mitglieds deaktivieren, Spieltag schließen und erneut
   öffnen; Checkbox-Zustand und Soll prüfen.
6. Ein ehemaliges Mitglied mit vorhandenem Option-A-Snapshot in der
   Checkbox-Liste kontrollieren; Snapshot-Name und Kennzeichnung prüfen.
7. Ein nicht beitragspflichtiges Mitglied weiterhin als Werfer auswählen und
   ein Highlight erfassen; eigenes Soll 0, übrige Beitragspflichtige korrekt.
8. Doppel-Shortleg-Abrechnung mit nur einem beitragspflichtigen Werfer prüfen
   (alle vier Kombinationen aus Beitragspflicht und Werferrolle).
9. Preisliste mit mehreren Regeln öffnen; korrekt ausgerichtete Tabellenzeilen,
   Zeilentrenner und Spaltenlinien prüfen.
10. Preisbeibehaltung aus V1.1 prüfen: Preis ändern und beibehalten, Batch- und
    Beitragspflicht-Änderungen durchführen, danach vollständige Neuberechnung;
    beibehaltene Preise bleiben zunächst erhalten und werden anschließend
    aktualisiert.
11. Einen anderen Spieltag öffnen; dort unveränderte Beitragspflicht prüfen.
12. PDF-Spieltagsbericht exportieren; Batch-Ereignisse und Beitragspflicht
    prüfen.

## 11. Empfohlene Reihenfolge der Umsetzung

1. **WP1** – Mannschaft umbenennen (klein, unabhängig).
2. **WP2** – Batch-Domain (Grundlage für WP3).
3. **WP3** – Anzahl-Feld (UI auf WP2).
4. **WP4** – Liability-Domain (Grundlage für WP5).
5. **WP5** – Liability-UI (UI auf WP4).
6. **WP6** – Preislistenlayout (unabhängig, kleiner Fix).
7. **WP7** – Regression, Dokumentation, Abschlussprüfung.

Nach jedem WP:

- `npx tsc --noEmit`
- betroffene Tests
- `git diff --check`
- kurze fachliche Sichtprüfung

Nach WP7 zusätzlich:

- `npm test`
- `npm run build`
- Rust-Persistenztests, soweit lokal möglich
- vollständige manuelle Prüfliste

## 12. Definition of Done für 1.2.0

- Alle vier geplanten Funktionen sind umgesetzt und dokumentiert.
- Keine Schemaänderung und keine neue Migration.
- Bestehende `.hkc`-Dateien bleiben ohne Datenverlust lesbar.
- Preisbeibehaltung aus V1.1.0 ist nachweislich unverändert.
- Batch-Ereignisse werden in Abrechnung, Statistik, Vorschauen und PDF
  einzeln berücksichtigt.
- Die individuelle Beitragspflicht ist pro Spieltag persistiert und
  unabhängig von anderen Spieltagen.
- Nicht beitragspflichtige Mitglieder können weiterhin werfen.
- Die Preisliste ist bei mehreren Einträgen korrekt ausgerichtet.
- Alle automatischen Tests und der Produktionsbuild sind erfolgreich.
- Die Version ist konsistent auf `1.2.0` gesetzt. Commit, Tag und Release
  erfolgen erst nach ausdrücklicher Freigabe.
