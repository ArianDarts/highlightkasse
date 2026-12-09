# TECHNICAL_REQUIREMENTS – Umsetzungsvorgaben

## 1. Empfohlener Stack

Implementierte Architektur:

- Tauri 2 für Desktop-Shell und native Paketierung
- React 18
- TypeScript
- Vite 5
- SQLite als portable Profil-Datenbank über `rusqlite` (gebündelt)
- Rust/Tauri-Kommandos für Dateizugriff und Datenbankzugriff
- pdfmake 0.3 mit eingebettetem Roboto-VFS für offlinefähige PDFs
- Vitest + Testing Library für Frontend-, Domain- und UI-Tests
- Rust-Tests, rustfmt und Clippy für die Persistenzschicht

Eine Stack-Änderung ist nur mit Begründung und ausdrücklicher Zustimmung zulässig.

## 2. Desktop-Anwendung

- echte Desktop-Anwendung, kein manuell zu startender Webserver
- Windows 11 als Hauptziel
- Windows 10-Kompatibilität soweit mit gewählten Versionen/Abhängigkeiten realistisch
- später Linux-Build grundsätzlich möglich halten
- Installer oder portable EXE bereitstellen
- klare App-Metadaten und Icon-Platzhalter
- keine Administratorrechte für den normalen Betrieb verlangen
- immer nur eine Saison gleichzeitig geöffnet
- Schutz gegen versehentlichen Mehrfachstart derselben Datei
- Light- und Dark-Theme über zentrale CSS-Variablen; Light ist Standard

## 3. Datenbank

- SQLite
- eine Datei pro Mannschaftsprofil und Saison
- Endung `.hkc`
- aktuelles Schema: **Version 2**
- Dateien der Schema-Version 1 werden beim Öffnen mit vorheriger Sicherungskopie migriert
- Datenbankzugriff über Repository-/Service-Schicht
- Migrationen mit Versionsnummer (`PRAGMA user_version`, `app_meta.schema_version`)
- Transaktionen für Mehrfachänderungen
- Parameterbindung gegen SQL-Injection
- keine SQL-Abfragen in UI-Komponenten
- `PRAGMA foreign_keys = ON`
- `PRAGMA integrity_check` beim Öffnen
- `journal_mode = DELETE` oder ein anderes Modus, der keine zwingenden `-wal`/`-shm`-Sidecar-Dateien für die Portabilität erzeugt
- Sicherungskopie vor Migrationen und vor riskanten historischen Änderungen
- keine Zahlungstabellen, keine Zahlungslogik, kein Änderungsprotokoll in Version 1
- kein Spieltagsstatus „offen“/„abgeschlossen“
- keine unveränderliche Preis-Historie. Die `retained_*`-Spalten in `highlight_event` sind eine ausdrücklich gewählte, vorübergehende Momentaufnahme.

### 3.1 Schema V2

- `highlight_event` besitzt die optionalen Spalten:
  - `retained_price_per_payer_cents`
  - `retained_rule_id` (bewusst ohne Fremdschlüssel, damit die Momentaufnahme eine gelöschte Regel überlebt)
  - `retained_range_min`
  - `retained_range_max`
  - `retained_category`
  - `retained_at`
- `highlight_event_thrower.member_id` ist nullable. Die Tabelle wird bei der Migration über `create → copy → drop → rename` neu aufgebaut; der Index `idx_highlight_event_thrower_member` wird neu angelegt.
- `validate_season` akzeptiert Werfer ohne Mitgliedsbezug und erlaubt mehrere solche Werfer, z. B. beide Werfer eines Doppel-Shortlegs. `display_name_snapshot` bleibt Pflicht.
- `load_season`/`replace_season` lesen und schreiben die neuen Spalten und erhalten `NULL`-Mitgliedsbezüge.

### 3.2 Lösch- und Änderungsregeln in der Datenbank

- Endgültige Löschung eines Spieltags muss tatsächlich in der Datenbank erfolgen.
- Zugehörige `GameDayMember`-, `HighlightEvent`- und `HighlightEventThrower`-Datensätze werden kaskadierend gelöscht.
- Eine gelöschte Preisregel setzt `HighlightEvent.rule_id` auf `NULL`, sofern die betroffenen Highlights behalten und nicht neu zugeordnet werden. Bei `keep-prices` bleiben die `retained_*`-Felder gültig.
- Bei „Highlights ebenfalls löschen“ (`delete-highlights`) werden die betroffenen `HighlightEvent`- und `HighlightEventThrower`-Datensätze gelöscht.
- Mitglieder können archiviert werden (`status = archived`, `archive_option`, `archived_at`) oder endgültig gelöscht werden:
  - `delete-highlights`: Mitglied, Snapshots und alle betroffenen Highlights samt Werfern löschen.
  - `keep-highlights`: Mitglied und Snapshots löschen; `HighlightEventThrower.member_id` betroffener Werfer auf `NULL` setzen; `display_name_snapshot` bleibt erhalten.
- Bei der Archivierung mit Austrittsoption A wird `GameDayMember.is_liable` für bestehende Spieltage auf `1` gesetzt. Bei Austrittsoption B bleiben bestehende Spieltage unverändert; das Mitglied wird in künftig angelegten Spieltagen nicht mehr übernommen.
- Massen-Neuberechnungen nach Preis-, Bereichs- oder Regeländerungen sowie Mitgliederlöschungen erfolgen in einer einzigen Transaktion.

## 4. Architektur

Schichten:

1. UI (React-Komponenten)
2. Application Services / Use Cases
3. Domain (Regeln und Berechnungen)
4. Persistence (SQLite-Repository)
5. Tauri Bridge / native Funktionen

Die fachliche Abrechnungslogik muss ohne UI aufrufbar und testbar sein. Keine Abrechnungslogik in React-Komponenten.

### 4.1 Domain

- Geld, Preisregeln, Mitglieder, Spieltage, Highlights, Berechnung und Aggregation.
- Reine Funktionen ohne Datenbank- und UI-Abhängigkeit.
- Zentrale Validierung von Wertebereichen, Überschneidungen, Werfern und Doppel-Shortlegs.
- Zentrale Berechnung der Beiträge und Sollbeträge.
- Zentrale Preiszuordnungsfunktion, die ein Highlight anhand von Kategorie, Wert und Regelbestand einer Regel zuordnet oder als „keine gültige Preisregel“ (`rule_id = NULL`) markiert.
- Zentrale Neuberechnungsfunktion, die nach jeder Preis-, Bereichs- oder Regeländerung alle Highlights neu auswertet und eine Preis-Beibehaltung entfernt.
- Preis-Beibehaltung als eigenes Modul (`src/domain/retention.ts`): Auflösung des effektiven Preises, Beibehalten und Entfernen der Momentaufnahme.
- Regelstrategien (`src/domain/priceRules.ts`):
  - `RuleChangeStrategy = "recalculate" | "retain"`
  - `RuleDeletionStrategy = "delete-highlights" | "keep-highlights" | "keep-prices"`
  - `applyPriceRuleUpdate`, `applyPriceRuleActivation`, `applyRuleDeletion`
- Mitgliederlöschung (`src/domain/memberDeletion.ts`):
  - `MemberDeletionStrategy = "delete-highlights" | "keep-highlights"`
  - `applyMemberDeletion`, `deleteMember`
- Vorschauen (`src/domain/preview.ts`) verwenden für Regeländerungen, Regel-Löschungen und Mitgliederlöschungen dieselben Kernfunktionen wie die spätere Änderung.

### 4.2 Application Services

- Profilverwaltung, Mitglieder, Preisliste, Spieltage, Highlights, Auswertung.
- Orchestrierung von Validierung, Berechnung und Persistenz.
- Mehrstufige Änderungen werden als typisiertes ChangeSet in einer Transaktion ausgeführt.
- Preis- und Bereichsänderungen lösen die vollständige Neuberechnung aller Highlights aus; die Auswirkungen werden vor dem Speichern ermittelt und angezeigt.
- `ProfileSession.deletePriceRule` übergibt für `keep-prices` die vollständige Momentaufnahme einschließlich `retained_*`-Feldern; bei `keep-highlights` werden diese ausdrücklich als `null` gesendet.
- `ProfileSession.deleteMember(memberId, strategy)` verwendet die Domain-Fassade und speichert den vollständigen neuen Saisonstand über den bestehenden `update`/`saveSeason`-Pfad.
- Der `update`-Pfad aktualisiert `currentSeason` erst nach erfolgreichem Speichern. Ein Speicherfehler lässt den bisherigen Stand unverändert.

### 4.3 Persistence

- SQLite-Repositories in Rust.
- Typisierte Kommandos über die Tauri-Bridge.
- Laufzeitvalidierung an der IPC-Grenze.
- Keine generischen SQL-Strings aus der UI.
- Fehlercodes werden in verständliche deutsche Meldungen übersetzt.
- `RuleReassignment` enthält optional die `retained_*`-Felder und ist mit `#[serde(default)]` rückwärtskompatibel.
- `delete_price_rule` behandelt `KeepHighlights` und `KeepPrices` über denselben Transaktionspfad: Regel löschen, anschließend die von der Anwendung gelieferten Neu-Zuordnungen schreiben.
- Die gemeinsame Hilfsfunktion `apply_reassignments` schreibt `rule_id` und alle `retained_*`-Spalten; nicht gesetzte Werte werden als `NULL` geschrieben. Dadurch beendet eine Neuberechnung eine frühere Beibehaltung.

## 5. Geldberechnung

- Integer-Cent als einzige interne Geldrepräsentation.
- Eingabeformat deutsch (z. B. `0,50`), Anzeige mit zwei Nachkommastellen und Eurozeichen.
- Intern kein Float für Geld.
- Bei Doppel-Shortleg Option B: jeder beitragspflichtige Werfer zahlt `ceil(p / 2)`.
- Die Summe der Beiträge kann bei ungeradem `p` um 1 Cent über dem mathematischen Halbierungswert liegen; das ist beabsichtigt.
- Summenprüfung pro Highlight und pro Spieltag.
- Property-Tests für Summen- und Rundungsinvarianten.
- Ein Highlight ohne gültige Preisregel erzeugt keinen Beitrag und wird nicht in monetäre Summen eingerechnet; die betroffenen Summen werden als unvollständig gekennzeichnet.

## 6. Preiszuordnung und Neuberechnung

- Ein Highlight speichert regulär keinen Preis und keine Regelgrenze, sondern nur `rule_id` (nullable).
- Der Preis wird bei jeder Auswertung aus der aktuell zugeordneten Regel abgeleitet.
- Liegt eine beibehaltene Preiszuordnung vor, hat diese Vorrang vor dem aktuellen Regelbestand.
- Jede Änderung an Preisen, Wertebereichen, Kategorien oder am Aktivstatus stößt eine vollständige Neuberechnung an.
- Es gibt keine Option „nur zukünftige Highlights ändern“.
- Zuordnungsalgorithmus:
  1. Existiert die aktuell zugeordnete Regel noch und enthält ihr Bereich den Wert, bleibt sie maßgeblich – auch wenn sie inaktiv ist.
  2. Andernfalls wird eine aktive Regel derselben Kategorie gesucht, deren Bereich den Wert enthält.
  3. Gibt es genau eine passende aktive Regel, wird das Highlight dieser Regel zugeordnet.
  4. Gibt es keine passende aktive Regel, wird `rule_id = NULL` gesetzt („keine gültige Preisregel“).
- Für neue Highlights werden ausschließlich aktive Regeln berücksichtigt.
- Es gibt keine manuelle Preiszuweisung.
- Wird eine passende aktive Regel später angelegt oder reaktiviert, werden unzugeordnete Highlights bei der nächsten Zuordnung automatisch wieder zugeordnet. Das Anlegen einer neuen Regel beendet keine bestehende Beibehaltung.
- Vor dem Speichern werden die Auswirkungen einer Preis-/Bereichs-/Kategorie-/Statusänderung angezeigt: geänderte Regel, alter/neuer Bereich, Preis oder Status, Anzahl betroffener Highlights, betroffene Spieltage, finanzielle Auswirkung soweit berechenbar.
- Betroffenheit wird anhand der tatsächlichen Auswirkung auf Regel und Preis ermittelt; wirkungslose Änderungen gelten nicht als Betroffenheit.
- Strategien:
  - `recalculate`: vollständige Neuberechnung, beendet eine frühere Beibehaltung.
  - `retain`: hält für betroffene, noch nicht beibehaltene Highlights die bisherige Preiszuordnung und den bisherigen Preis fest; bereits beibehaltene Preise werden nicht überschrieben. Hatte ein betroffenes Highlight bisher keinen gültigen Preis, wird es nach den neuen Regeln zugeordnet.

## 7. UX und automatisches Speichern

- dynamische Tabellen/Raster
- Tastaturbedienung
- sinnvolle Fokusreihenfolge
- direkte Validierung
- klare Lade-/Speicherzustände
- Bestätigungsdialoge mit Auswirkungen
- zentrale Theme-Umschaltung (Light/Dark) über `data-theme` und `color-scheme`
- **Automatisches Speichern:** Alle Änderungen werden unmittelbar und transaktional gespeichert. Es gibt keinen manuellen Speichern-Button.
- Bei einem Speicherfehler muss die Oberfläche den Fehler sichtbar anzeigen und darf keinen Erfolg vortäuschen.
- Beim Profilwechsel oder Schließen dürfen keine ungesicherten Änderungen stillschweigend verloren gehen.
- Keine ungesicherten Änderungen beim Profilwechsel.

## 8. PDF-Export

Mindestens folgende PDFs:

1. Gesamtabrechnung der Saison
2. Abrechnung einzelner Spieltage
3. Mitgliederstatistiken
4. Saisonübersicht mit allen Highlights

Anforderungen:

- Mannschaftsname und Saisonbezeichnung
- Mitgliederabrechnung
- Spieltagsübersicht
- Highlight-Statistik
- Sollbeträge
- Erstellungsdatum
- gut lesbares Drucklayout
- deutsche Betrags- und Datumsdarstellung
- eingebettete Schriftart mit Umlauten und Eurozeichen
- Highlights ohne gültige Preisregel werden als solche ausgewiesen; betroffene Summen sind als unvollständig gekennzeichnet
- beibehaltene Preise werden als solche ausgewiesen

Die PDF-Erzeugung erfolgt mit pdfmake und eingebettetem Roboto-VFS vollständig offline.

## 9. Tests

- Unit-Tests für Preisbereichsvalidierung (inklusive Grenzen und inaktiver Regeln)
- Unit-Tests für Einzelabrechnung
- Unit-Tests für Doppelabrechnung inklusive Aufrundung und beider Optionen
- Unit-Tests für Archivierung mit Austrittsoption A und B
- Unit-Tests für Reaktivierung und Namens-Snapshots
- Unit-Tests für Werferauswahl inklusive nachträglich angelegter, archivierter und gelöschter Mitglieder
- Unit-Tests für automatische Neuberechnung bei Preis-, Bereichs-, Kategorie- und Statusänderungen über alle Spieltage
- Unit-Tests für die Zuordnung bzw. Nicht-Zuordnung zu Regeln (`rule_id = NULL`)
- Unit-Tests für die Preis-Beibehaltung:
  - Beibehaltung trotz geänderter Regel
  - Gültigkeit nach gelöschter Regel
  - Berücksichtigung in Highlight-, Mitglieder- und Regelstatistik
  - keine Überschreibung einer bestehenden Beibehaltung
  - beibehaltener Preis 0 Cent
  - beibehaltenes Doppel-Shortleg
  - vollständige Neuberechnung beendet die Beibehaltung
  - Wertänderung beendet die Beibehaltung
- Unit-Tests für das Löschen von Preisregeln mit allen drei Strategien
- Unit-Tests für das Bearbeiten von Highlights auf inaktiven Regeln
- Unit-Tests für Mitgliederlöschung mit beiden Strategien, historischen Werfern und doppelten Shortlegs
- Unit-Tests für Vorschauen von Regel- und Mitgliederänderungen
- Unit-Tests für Saisonaggregation inklusive unvollständiger Summen
- Unit-Tests für das Theme-System (Light/Dark, Speicherung, Wiederherstellung, ungültige Werte)
- Integrationstests für Profil anlegen/öffnen/speichern/schließen/erneut öffnen
- Integrationstests für die Migration Schema 1 → 2 inklusive Sicherungskopie und historischer Werfer
- Integrationstests für endgültige Spieltagslöschung mit Kaskade
- Integrationstests für Profilisolation
- Integrationstests für transaktionale Massen-Neuberechnung
- Integrationstests für `keep-prices` und `keep-highlights` in der Persistenz
- UI-Tests für kritische Abläufe, soweit sinnvoll
- PDF-Tests mit realistischen Beispieldaten

## 10. Sicherheit und Zuverlässigkeit

- lokale Daten, keine Telemetrie erforderlich
- keine Passwörter oder persönlichen Daten erforderlich
- Datenbankzugriffe nur über geprüfte Services
- Eingaben validieren
- Fehler nicht verschlucken
- keine automatische Datenlöschung außer der ausdrücklich bestätigten endgültigen Spieltagslöschung sowie der ausdrücklich gewählten Regel- oder Mitgliederlöschung
- Backup vor Migrationen und größeren historischen Änderungen
- Dateisperren und Konflikte verständlich behandeln

## 11. Build und Auslieferung

Entwicklung und Tests laufen lokal unter Fedora/Linux. Der Windows-Build läuft über GitHub Actions (`.github/workflows/build.yml`):

- Trigger: `workflow_dispatch`, Pushes auf `main` und Tags `v*`.
- Läuft auf `windows-latest` mit Node.js 22 und der Rust-MSVС-Toolchain.
- Führt `npm ci`, `npm test` und den Tauri-Windows-Build aus.
- Stellt den NSIS-Installer als Workflow-Artefakt `Highlightkasse-Windows-Installer` bereit.
- Bei Tags `v*` prüft der Workflow, ob der Tag zur Version in `package.json` passt, und erstellt ein GitHub-Release mit dem Installer.

Ein vollständiger Tauri-Build unter Fedora benötigt zusätzlich die Systembibliotheken (`webkit2gtk4.1-devel`, `gtk3-devel`, `libappindicator-gtk3-devel`, `librsvg2-devel`, `openssl-devel`). Fehlen sie, sind Frontend-, Domain- und Persistenzkern-Tests weiterhin vollständig ausführbar; maßgeblich für die Windows-Auslieferung ist der Actions-Build.

## 12. Ausdrücklich nicht Bestandteil von Version 1.2.0

- Zahlungsverwaltung
- allgemeine Anwesenheitskontrolle
- separates Änderungsprotokoll / Audit-Log
- Excel-Import
- Online-Synchronisierung
- Mehrbenutzer-Bearbeitung
- Benutzerkonten und Rollen
- mehrere Saisons innerhalb einer `.hkc`-Datei
- Spieltagsstatus „offen“/„abgeschlossen“
- unveränderliche Highlight-Preis-Historie (die Preis-Beibehaltung ist nur eine vorübergehende Momentaufnahme)
- manuelle Preiszuweisung für Highlights
