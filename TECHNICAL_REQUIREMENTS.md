# TECHNICAL_REQUIREMENTS – Umsetzungsvorgaben

## 1. Empfohlener Stack

Vorgeschlagene Architektur:

- Tauri 2 für Desktop-Shell und native Paketierung
- React
- TypeScript
- Vite
- SQLite als portable Profil-Datenbank
- Rust/Tauri-Kommandos für Dateizugriff und Datenbankzugriff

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

## 3. Datenbank

- SQLite
- eine Datei pro Mannschaftsprofil und Saison
- Endung `.hkc`
- Datenbankzugriff über Repository-/Service-Schicht
- Migrationen mit Versionsnummer
- Transaktionen für Mehrfachänderungen
- Parameterbindung gegen SQL-Injection
- keine SQL-Abfragen in UI-Komponenten
- `PRAGMA foreign_keys = ON`
- `PRAGMA integrity_check` beim Öffnen
- `journal_mode = DELETE` oder ein anderes Modus, der keine zwingenden `-wal`/`-shm`-Sidecar-Dateien für die Portabilität erzeugt
- Sicherungskopie vor Migrationen und vor riskanten historischen Änderungen
- keine Zahlungstabellen, keine Zahlungslogik, kein Änderungsprotokoll in Version 1
- kein Spieltagsstatus „offen“/„abgeschlossen“
- keine Tabelle und keine Felder für dauerhaft festgeschriebene Highlight-Preise (Preis-Snapshots)

### 3.1 Lösch- und Änderungsregeln in der Datenbank

- Endgültige Löschung eines Spieltags muss tatsächlich in der Datenbank erfolgen.
- Zugehörige `GameDayMember`-, `HighlightEvent`- und `HighlightEventThrower`-Datensätze werden kaskadierend gelöscht.
- Eine gelöschte Preisregel setzt `HighlightEvent.rule_id` auf `NULL` (sofern die betroffenen Highlights behalten werden sollen); es gibt keine Preis-Snapshots, die erhalten bleiben müssten.
- Bei „Zugehörige Highlights ebenfalls löschen“ werden die betroffenen `HighlightEvent`- und `HighlightEventThrower`-Datensätze gelöscht.
- Mitglieder werden nicht physisch gelöscht, sondern archiviert (`status = archived`, `archive_option`, `archived_at`).
- Bei der Archivierung mit Austrittsoption A wird `GameDayMember.is_liable` für bestehende Spieltage auf `1` gesetzt. Bei Austrittsoption B bleiben bestehende Spieltage unverändert; das Mitglied wird in künftig angelegten Spieltagen nicht mehr übernommen. Für Option B ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich.
- Massen-Neuberechnungen nach Preis-, Bereichs- oder Regeländerungen erfolgen in einer einzigen Transaktion.

## 4. Architektur

Empfohlene Schichten:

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
- Zentrale Neuberechnungsfunktion, die nach jeder Preis-, Bereichs- oder Regeländerung alle Highlights neu auswertet.

### 4.2 Application Services

- Profilverwaltung, Mitglieder, Preisliste, Spieltage, Highlights, Auswertung.
- Orchestrierung von Validierung, Berechnung und Persistenz.
- Mehrstufige Änderungen werden als typisiertes ChangeSet in einer Transaktion ausgeführt.
- Preis- und Bereichsänderungen lösen die vollständige Neuberechnung aller Highlights aus; die Auswirkungen werden vor dem Speichern ermittelt und angezeigt.

### 4.3 Persistence

- SQLite-Repositories in Rust.
- Typisierte Kommandos über die Tauri-Bridge.
- Laufzeitvalidierung an der IPC-Grenze.
- Keine generischen SQL-Strings aus der UI.
- Fehlercodes werden in verständliche deutsche Meldungen übersetzt.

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

- Ein Highlight speichert keinen Preis und keine Regelgrenze, sondern nur `rule_id` (nullable).
- Der Preis wird bei jeder Auswertung aus der aktuell zugeordneten Regel abgeleitet.
- Jede Änderung an Preisen oder Wertebereichen berechnet alle vorhandenen Highlights über alle Spieltage hinweg neu.
- Es gibt keine Option „nur zukünftige Highlights ändern“.
- Zuordnungsalgorithmus:
  1. Existiert die aktuell zugeordnete Regel noch und enthält ihr Bereich den Wert, bleibt sie maßgeblich – auch wenn sie inaktiv ist.
  2. Andernfalls wird eine aktive Regel derselben Kategorie gesucht, deren Bereich den Wert enthält.
  3. Gibt es genau eine passende aktive Regel, wird das Highlight dieser Regel zugeordnet.
  4. Gibt es keine passende aktive Regel, wird `rule_id = NULL` gesetzt („keine gültige Preisregel“).
- Für neue Highlights werden ausschließlich aktive Regeln berücksichtigt.
- Es gibt keine manuelle Preiszuweisung.
- Wird eine passende aktive Regel später angelegt oder reaktiviert, werden unzugeordnete Highlights bei der nächsten Neuberechnung automatisch wieder zugeordnet.
- Vor dem Speichern werden die Auswirkungen einer Preis-/Bereichsänderung angezeigt: geänderte Regel, alter/neuer Bereich bzw. Preis, Anzahl betroffener Highlights, betroffene Spieltage, finanzielle Auswirkung soweit berechenbar.
- Die Neuberechnung erfolgt nach Bestätigung automatisch und ist nicht optional.

## 7. UX und automatisches Speichern

- dynamische Tabellen/Raster
- Tastaturbedienung
- sinnvolle Fokusreihenfolge
- direkte Validierung
- klare Lade-/Speicherzustände
- Bestätigungsdialoge mit Auswirkungen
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

Die konkrete PDF-Bibliothek wird im Umsetzungsschritt festgelegt. Sie muss offline funktionieren und auf Windows zuverlässig laufen.

## 9. Tests

- Unit-Tests für Preisbereichsvalidierung (inklusive Grenzen und inaktiver Regeln)
- Unit-Tests für Einzelabrechnung
- Unit-Tests für Doppelabrechnung inklusive Aufrundung und beider Optionen
- Unit-Tests für Archivierung mit Austrittsoption A und B
- Unit-Tests für Reaktivierung und Namens-Snapshots
- Unit-Tests für Werferauswahl inklusive nachträglich angelegter und archivierter Mitglieder
- Unit-Tests für automatische Neuberechnung bei Preis- und Bereichsänderungen über alle Spieltage
- Unit-Tests für die Zuordnung bzw. Nicht-Zuordnung zu Regeln (`rule_id = NULL`)
- Unit-Tests für das Löschen von Preisregeln mit beiden Auswahlmöglichkeiten
- Unit-Tests für das Bearbeiten von Highlights auf inaktiven Regeln
- Unit-Tests für Saisonaggregation inklusive unvollständiger Summen
- Integrationstests für Profil anlegen/öffnen/speichern/schließen/erneut öffnen
- Integrationstests für endgültige Spieltagslöschung mit Kaskade
- Integrationstests für Profilisolation
- Integrationstests für transaktionale Massen-Neuberechnung
- UI-Tests für kritische Abläufe, soweit sinnvoll
- PDF-Tests mit realistischen Beispieldaten

## 10. Sicherheit und Zuverlässigkeit

- lokale Daten, keine Telemetrie erforderlich
- keine Passwörter oder persönlichen Daten erforderlich
- Datenbankzugriffe nur über geprüfte Services
- Eingaben validieren
- Fehler nicht verschlucken
- keine automatische Datenlöschung außer der ausdrücklich bestätigten endgültigen Spieltagslöschung und der ausdrücklich gewählten Löschung betroffener Highlights beim Löschen einer Preisregel
- Backup vor Migrationen und größeren historischen Änderungen
- Dateisperren und Konflikte verständlich behandeln

## 11. Build und Auslieferung

Am Ende muss eine reproduzierbare Anleitung existieren:

- Voraussetzungen für Entwicklung
- Entwicklungsstart
- Tests
- Windows-Build
- Ausgabeort der EXE/des Installers
- Linux-Build-Hinweise für spätere Erweiterung

Die fertige Anwendung muss auf einem normalen Windows-10/11-Rechner ohne Entwicklungsumgebung startbar sein.

## 12. Ausdrücklich nicht Bestandteil von Version 1

- Zahlungsverwaltung
- allgemeine Anwesenheitskontrolle
- separates Änderungsprotokoll / Audit-Log
- Excel-Import
- Online-Synchronisierung
- Mehrbenutzer-Bearbeitung
- Benutzerkonten und Rollen
- mehrere Saisons innerhalb einer `.hkc`-Datei
- Spieltagsstatus „offen“/„abgeschlossen“
- dauerhaft festgeschriebene Highlight-Preise / Preis-Snapshots
- manuelle Preiszuweisung für Highlights
