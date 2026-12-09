# Highlightkasse – Projektunterlagen

Diese Unterlagen beschreiben die verbindliche Spezifikation einer offlinefähigen Desktop-Anwendung zur Verwaltung einer mannschaftsinternen Darts-Highlightkasse.

## Status

- Die Spezifikation wurde nach den fachlichen Entscheidungen W-01 bis W-33 sowie Q-01 bis Q-08 finalisiert. Für Version 1.1.0 wurden die Arbeitspakete WP1–WP11 umgesetzt, für Version 1.2.0 die Arbeitspakete WP1–WP7 (siehe `docs/PLAN_1.2.0.md`).
- Die Anwendung ist als Entwicklungsstand 1.2.0 implementiert: Profilverwaltung, Domain-/Beitragslogik, SQLite-Persistenz mit Schema V2, Oberfläche, Light-/Dark-Theme, PDF-Exporte, nachträgliche Teamumbenennung, Mehrfachanlage von Highlights, Beitragspflicht je Spieltag und automatische Tests.
- Die technische Versionsnummer ist in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` und den Cargo-Lockdateien konsistent auf `1.2.0` gesetzt.
- Entwicklung und Tests finden lokal unter Fedora statt. Der Windows-Build wird über GitHub Actions erzeugt und als Workflow-Artefakt bereitgestellt; Tags `v*` erzeugen zusätzlich ein GitHub-Release. Siehe `BUILD_WINDOWS.md`.
- Es verbleiben keine offenen fachlichen Fragen. Die fachlichen Regeln aus `BUSINESS_RULES.md` und die Abnahmefälle aus `TEST_PLAN.md` sind automatisiert abgedeckt.

## Empfohlene Reihenfolge

1. `PROJECT_OVERVIEW.md` – Ziel und Umfang
2. `BUSINESS_RULES.md` – verbindliche Abrechnungsregeln
3. `UI_DESIGN.md` – Seiten und Bedienabläufe
4. `DATA_MODEL.md` – Datenstruktur, Historie und portable Mannschaftsdatei
5. `TECHNICAL_REQUIREMENTS.md` – technische Umsetzung
6. `TEST_PLAN.md` – fachliche Tests und Abnahmekriterien
7. `OPENCODE_PROMPTS.md` – Arbeitsanweisungen für die schrittweise Umsetzung
8. `docs/WORKLOG_1.1.0.md` – Umsetzungsprotokoll der Version 1.1.0
9. `docs/PLAN_1.2.0.md` – Umsetzungsstand und Prüfliste der Version 1.2.0

## Verbindliche Grundentscheidungen

- **Eine `.hkc`-Datei entspricht genau einer Saison.** Alle Spieltage einer Datei gehören zu dieser Saison.
- **Mehrere `.hkc`-Dateien sind vollständig unabhängig.** Es ist immer nur eine Saison gleichzeitig geöffnet.
- **Es gibt keine Zahlungsverwaltung.** Die Anwendung berechnet ausschließlich, wer wie viel pro Spieltag und insgesamt über die Saison zahlen muss. Es gibt keine erfassten Zahlungen, keine Teilzahlungen, keine offenen Forderungen und keine Guthaben.
- **Jedes Highlight wird mit seinem konkreten Wert erfasst.** Highscore und Highfinish mit ihrem Zahlenwert, Shortleg mit der konkreten Dartanzahl.
- **Ein Doppel-Shortleg ist genau ein Ereignis mit genau zwei unterschiedlichen Werfern.** Es gibt die Abrechnungsoptionen A (beide Werfer befreit) und B (beide Werfer zahlen je die Hälfte). Bei Option B wird jeder halbe Betrag einzeln auf den nächsten vollen Cent aufgerundet.
- **Abwesenheit hat keinen Einfluss auf die Beitragspflicht.** Es gibt keine allgemeine Anwesenheitskontrolle und keine Erfassung einzelner Spiele, Matches oder Legs.
- **Es gibt keinen Status „offen“ oder „abgeschlossen“ für Spieltage.** Spieltage können jederzeit angelegt und bearbeitet werden.
- **Mitglieder können archiviert oder endgültig gelöscht werden.** Die Archivierung mit Austrittsoption A („Beitrag für alles“) oder B („Nur gespielte Spieltage“) bleibt erhalten und ist von der endgültigen Löschung getrennt. Beim endgültigen Löschen wird gewählt, ob die zugehörigen Highlights mitgelöscht oder mit historischem Werfernamen behalten werden.
- **Archivierte und gelöschte Mitglieder erscheinen nicht mehr im Mitglieder-Raster und nicht mehr in der Werferauswahl.** Mitglieder, die erst nach dem Anlegen eines Spieltags angelegt werden, dürfen dort dennoch als Werfer ausgewählt werden; ihr Name wird zum Auswahlzeitpunkt am Highlight gespeichert.
- **Spieltage sind endgültig löschbar.** Bei vorhandenen Daten ist eine deutliche Warnung und zusätzliche Bestätigung erforderlich; danach werden der Spieltag und alle zugehörigen Daten endgültig gelöscht.
- **Preisänderungen berechnen grundsätzlich alle vorhandenen Highlights neu.** Bei betroffenen Highlights kann der Benutzer stattdessen „Bisherige Preise beibehalten“ wählen. Diese Beibehaltung ist eine vorübergehende Momentaufnahme und wird durch eine spätere vollständige Neuberechnung wieder beendet. Maßgeblich sind sonst immer die aktuell gültigen Preisregeln, auch für vergangene Spieltage.
- **Beim Löschen einer Preisregel entscheidet der Benutzer** zwischen „Highlights löschen“, „Highlights neu bewerten“ und „Bisherige Preise beibehalten“.
- **Es gibt in Version 1 kein separates Änderungsprotokoll.**
- **Es gibt in Version 1 keinen Excel-Import.**
- **Geld wird ausschließlich in ganzzahligen Centbeträgen berechnet.** Anzeige und Eingabe erfolgen in deutschen Formaten (z. B. `1.234,56 €`, `05.12.2026`).
- **Alle Änderungen werden automatisch und unmittelbar gespeichert.** Es gibt keinen manuellen Speichern-Button.
- **Die Oberfläche bietet Light und Dark Mode.** Light ist Standard; die Auswahl wird lokal gespeichert und ist nicht Teil der `.hkc`-Datei.

## Begriffe

- **Mannschaftsprofil / Saison:** Eine eigenständige `.hkc`-Datei mit Mitgliedern, Preisliste, Spieltagen, Highlights und Auswertungen für genau eine Saison.
- **Mitglied:** Eine Person in der Mitgliederliste eines Profils. Mitglieder haben eine eindeutige ID; Namen müssen nicht eindeutig sein.
- **Aktives Mitglied:** Ein Mitglied mit Status `active`. Es erscheint im Mitglieder-Raster neuer Spieltage und in der Werferauswahl.
- **Archiviertes Mitglied:** Ein Mitglied mit Status `archived`. Es bleibt für die Historie erhalten und kann reaktiviert werden; es erscheint nicht mehr in der aktiven Mitgliederverwaltung.
- **Gelöschtes Mitglied / historischer Werfer:** Ein endgültig gelöschtes Mitglied. Seine Highlights können mit `member_id = NULL` und dem damaligen Anzeigenamen erhalten bleiben.
- **Beitragspflichtiges Mitglied:** Ein Mitglied, das für einen konkreten Spieltag im Snapshot der beitragspflichtigen Mitglieder enthalten ist. Die Beitragspflicht kann für genau diesen Spieltag in der Spieltagsansicht geändert werden.
- **Beitrag / Soll:** Der rechnerisch geschuldete Betrag eines Mitglieds für ein Highlight, einen Spieltag oder die Saison.
- **Highlight-Ereignis:** Ein konkretes, an einem Spieltag erfasstes Highlight mit Kategorie, Wert, aktuell zugeordneter Preisregel und einem oder zwei Werfern.
- **Beibehaltener Preis:** Eine vorübergehende Momentaufnahme von Regelzuordnung und Preis an einem Highlight (`retained_*`). Sie hat Vorrang vor dem aktuellen Regelbestand und wird bei einer vollständigen Neuberechnung entfernt.
- **Einzel-Highlight:** Highscore, Highfinish oder Shortleg mit genau einem Werfer.
- **Doppel-Shortleg:** Ein Shortleg-Ereignis mit genau zwei unterschiedlichen Werfern; es ist genau ein Ereignis.
- **Preisregel:** Eine Regel innerhalb einer Kategorie mit Untergrenze, Obergrenze und Preis pro beitragspflichtigem Mitglied. Der Preis wird bei jeder Auswertung aus der aktuell zugeordneten Regel abgeleitet, sofern kein beibehaltener Preis vorliegt.
- **Keine gültige Preisregel:** Zustand eines Highlights, das keiner gültigen Regel zugeordnet werden kann (`rule_id = NULL`). Es erzeugt keinen Beitrag; betroffene Summen werden als unvollständig gekennzeichnet.
- **Spieltag:** Ein Ligaspieltag mit Name und optionalen Metadaten. Es gibt keinen Status „offen“/„abgeschlossen“.
- **Austrittsoption A – Beitrag für alles:** Archiviertes Mitglied bleibt für alle bestehenden und künftigen Spieltage beitragspflichtig.
- **Austrittsoption B – Nur gespielte Spieltage:** Archiviertes Mitglied bleibt für alle Spieltage bis zum Ausscheiden beitragspflichtig, nicht aber für danach angelegte Spieltage. Es ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich.
- **Mitgliedssnapshot:** Die zum Zeitpunkt der Spieltagserstellung übernommene Mitgliederliste mit damaligem Namen und Beitragspflicht.
- **Saison:** Der Zeitraum, der durch genau eine `.hkc`-Datei abgebildet wird.

## Hinweis zur Excel-Vorlage

Die ursprünglich verwendete Excel-Datei `DC_Tschambolaia_III_Highlightkasse_2026-27.xlsx` dient ausschließlich als fachliche Referenz für die bisherige Abrechnung und die Saisonübersicht. Sie ist nicht Bestandteil des Projektordners und wird für Version 1 nicht benötigt.

- Ein Import der Excel-Datei ist **nicht Bestandteil von Version 1**. Mitglieder, Preisregeln und Spieltage werden neu angelegt.
- Die Excel-Datei enthält sieben Mitglieder: Hannes, Maurice, Eugen, Sven, Markus, Christian und Nico. Die neue Anwendung ist nicht auf sieben Mitglieder festgelegt.
- Die Excel-Datei enthält Highfinish- und Shortleg-Regeln; die neue Anwendung unterstützt zusätzlich Highscore als eigene Kategorie.
- Die beiden Einträge mit dem Wert `0,5` beim 14-Darter im ersten Spieltagsblatt stehen in Excel für ein gemeinsames Doppel-Shortleg. In der neuen Anwendung wird daraus ein einziges Doppel-Shortleg-Ereignis mit zwei Werfern. Es gibt keine halben Highlight-Anzahlen.

## Arbeiten mit OpenCode

Nicht alle Aufgaben auf einmal bearbeiten. Zuerst den gesamten Dokumentensatz im Projektordner ablegen und OpenCode dort starten. Danach die Arbeitspakete aus `OPENCODE_PROMPTS.md` einzeln und in der angegebenen Reihenfolge bearbeiten.

Vor jedem größeren Implementierungsschritt:

- die relevanten Anforderungen lesen,
- den vorhandenen Projektstand untersuchen,
- einen konkreten Plan vorlegen,
- offene Widersprüche oder fehlende Entscheidungen benennen,
- erst nach Freigabe mit dem betreffenden Arbeitspaket beginnen.

Nach jedem Arbeitspaket müssen Tests ausgeführt und die Ergebnisse zusammengefasst werden. Keine großen, unkontrollierten Komplettimplementierungen.

## Projektname und Zielprofil

Arbeitstitel: **Highlightkasse**

Zielprofil zum Testen: **DC Tschambolaia III – Saison 2026/27**
