# PROJECT_OVERVIEW – Highlightkasse

## 1. Produktziel

Es soll eine kleine, zuverlässige und leicht bedienbare Windows-Desktop-Anwendung entstehen, mit der eine Darts-Mannschaft ihre interne Highlightkasse während einer Ligasaison verwalten kann.

Die Anwendung ersetzt eine Excel-Datei mit mehreren Tabellenblättern. Sie verwaltet:

- genau eine Saison pro Mannschaftsdatei,
- mehrere voneinander unabhängige Mannschaftsdateien,
- Mitglieder einer Mannschaft,
- eine konfigurierbare Preisliste,
- einzelne Ligaspieltage,
- erfasste Highlights mit konkreten Werten,
- automatisch berechnete Beitrags-/Sollbeträge pro Mitglied,
- saisonweite Statistiken und Abrechnungen,
- PDF-Exporte.

Die Anwendung ist kein Ligaverwaltungssystem. Sie verwaltet keine Spielstände, Legs, Tabellenplätze, Matchberichte oder Turnierabläufe. Sie verwaltet ausschließlich die Highlightkasse.

**Wichtig:** Eine Zahlungsverwaltung ist nicht Bestandteil der Anwendung. Es werden keine tatsächlichen Zahlungen, Teilzahlungen, offenen Forderungen, Stornierungen oder Guthaben erfasst. Die Software zeigt ausschließlich, wer wie viel pro Spieltag und insgesamt über die Saison zahlen muss.

## 2. Zielplattform

Primär:

- Windows 11
- nach Möglichkeit Windows 10

Später eventuell:

- Linux

Die Anwendung soll als installierbare bzw. ausführbare Desktop-Anwendung bereitgestellt werden. Gewünschtes Ergebnis ist eine Windows-EXE bzw. ein Windows-Installationspaket. Es soll keine browserbasierte Website sein, die der Benutzer manuell über einen lokalen Server starten muss.

Entwicklung und automatisierte Tests laufen lokal unter Fedora/Linux. Der Windows-Build wird über GitHub Actions auf `windows-latest` erzeugt und als Workflow-Artefakt bereitgestellt; Tags `v*` erzeugen zusätzlich ein GitHub-Release.

## 3. Offline-Betrieb

Die Kernfunktionen müssen vollständig offline funktionieren:

- Profile erstellen und öffnen
- Mitglieder verwalten
- Preisliste bearbeiten
- Spieltage verwalten
- Highlights mit konkreten Werten erfassen, bearbeiten und löschen
- Beiträge berechnen
- Saisonübersichten und Statistiken anzeigen
- PDF exportieren
- Mannschaftsdateien sichern und austauschen

Es darf keine Anmeldung, kein Cloudkonto, kein externer Server und keine Internetverbindung vorausgesetzt werden.

## 4. Mannschaftsprofile und portable Dateien

Beim Programmstart erscheint eine Startansicht:

- Neue Mannschaft erstellen
- Bestehende Mannschaft öffnen
- Zuletzt geöffnete Mannschaften anzeigen (optional, lokal auf diesem Rechner)

Jede `.hkc`-Datei entspricht genau einer Saison und ist vollständig eigenständig. Sie enthält ihre Mitglieder, Preisliste, Spieltage, Highlights und Auswertungsdaten.

Eine Mannschaftsdatei kann:

- an einem frei wählbaren Ort gespeichert,
- umbenannt,
- kopiert,
- per Messenger, E-Mail oder USB-Stick weitergegeben,
- auf einem anderen kompatiblen Rechner geöffnet werden.

Bevorzugtes internes Format: SQLite-Datenbankdatei mit eigener Dateiendung `.hkc`. Die Datei muss alle für das Profil notwendigen Daten enthalten. Keine externen Datenbankserver oder versteckten Pflichtdateien.

Beim Öffnen einer Datei werden Schema-Version und Datenintegrität geprüft. Dateien der Schema-Version 1 werden mit vorheriger Sicherungskopie auf Schema-Version 2 migriert. Bei inkompatiblen oder beschädigten Dateien erscheint eine verständliche Fehlermeldung; die Originaldatei darf nicht stillschweigend überschrieben werden.

Es können mehrere unabhängige `.hkc`-Dateien angelegt und geöffnet werden. Es ist jedoch immer nur eine Saison gleichzeitig geöffnet.

## 5. Navigation

Nach Öffnen eines Profils wird eine Hauptoberfläche mit linker Seitenleiste angezeigt:

1. Gesamtübersicht
2. Mitglieder
3. Preisliste
4. Spieltage

Der Profilname soll im Fenster oder in der Seitenleiste sichtbar sein. Ein Wechsel zu einer anderen Datei soll möglich sein, ohne Daten zu vermischen. In der Startansicht und in der oberen Leiste steht ein Umschalter für Light und Dark Mode bereit.

## 6. Kernprinzip der Beitragsberechnung

Ein Highlight erzeugt grundsätzlich einen Beitrag pro beitragspflichtigem Mitglied. Der oder die Werfer werden gemäß den festgelegten Regeln ganz oder teilweise von der Beitragspflicht für genau dieses Highlight befreit.

Die Berechnung muss pro Highlight-Ereignis nachvollziehbar sein. Sie darf nicht nur aus einer undurchsichtigen Gesamtsumme bestehen.

Anwesenheit ist kein Kriterium für die Beitragspflicht. Ein Mitglied muss auch dann für die Highlights anderer zahlen, wenn es am betreffenden Ligaspiel nicht anwesend war – sofern es für diesen Spieltag zum beitragspflichtigen Mitgliederkreis gehört.

Ein Mitglied muss nicht zwingend beitragspflichtig sein, um als Werfer ausgewählt zu werden. Beitragspflicht und Werferberechtigung sind voneinander unabhängig. Nicht beitragspflichtige Werfer zahlen für das Ereignis nichts; die übrigen beitragspflichtigen Mitglieder zahlen nach den normalen Regeln.

**Preisberechnung:** Grundsätzlich gibt es keine dauerhaft festgeschriebenen alten Preise. Jede Änderung an Preisen oder Wertebereichen berechnet alle vorhandenen Highlights über alle Spieltage hinweg neu. Maßgeblich sind die aktuell gültigen Preisregeln. Bei betroffenen Highlights kann der Benutzer jedoch bewusst „Bisherige Preise beibehalten“ wählen. Diese Beibehaltung ist eine vorübergehende Momentaufnahme und wird durch eine spätere vollständige Neuberechnung wieder beendet. Kann ein Highlight keiner gültigen Regel mehr zugeordnet werden, wird es als „keine gültige Preisregel“ gekennzeichnet; es entsteht kein falscher Preis, und die betroffenen Summen werden als unvollständig ausgewiesen.

**Spieltage:** Es gibt keinen Status „offen“ oder „abgeschlossen“. Spieltage können jederzeit angelegt und bearbeitet werden und müssen nicht abgeschlossen werden.

**Mitglieder:** Mitglieder können archiviert oder endgültig gelöscht werden. Bei der Archivierung wird zwischen zwei Optionen unterschieden: Option A („Beitrag für alles“) hält das Mitglied für alle bestehenden und künftigen Spieltage beitragspflichtig; Option B („Nur gespielte Spieltage“) hält es für alle Spieltage bis zum Ausscheiden beitragspflichtig, aber nicht für danach angelegte Spieltage. Für Option B ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich. Die endgültige Löschung ist davon getrennt und bietet zwei Strategien: „Mitglied und alle Highlights löschen“ oder „Mitglied löschen, Highlights behalten“. Bei der zweiten Variante bleiben die Highlights mit historischem Werfernamen erhalten.

Die verbindlichen Regeln stehen vollständig in `BUSINESS_RULES.md`. Bei Unklarheiten hat dieses Dokument Vorrang vor technischen Annahmen.

## 7. Umfang von Version 1.2.0

### 7.1 Bestandteil von Version 1.2.0

- Startansicht und Profilverwaltung
- neue Saison anlegen, bestehende `.hkc`-Datei öffnen, Datei wechseln
- Mannschaft nachträglich umbenennen, ohne den Speicherort der Datei zu ändern
- Migration bestehender Profile von Schema-Version 1 auf Schema-Version 2
- Mitglieder hinzufügen, bearbeiten, archivieren, reaktivieren und endgültig löschen
- Mitglieder-Snapshots pro Spieltag
- Archivierung mit Austrittsoption A („Beitrag für alles“) oder B („Nur gespielte Spieltage“)
- endgültige Mitgliederlöschung mit den Strategien „Highlights löschen“ und „Highlights behalten“
- historische Werfer ohne aktiven Mitgliedsbezug, auch in Doppel-Shortlegs
- Preisliste mit den Kategorien Highscore, Highfinish und Shortleg
- Preisregeln hinzufügen, bearbeiten, deaktivieren, reaktivieren und löschen
- Preisregeländerungen mit den Strategien „Alle Highlights aktualisieren“ und „Bisherige Preise beibehalten“
- Regel-Löschung mit den Strategien „Highlights löschen“, „Highlights neu bewerten“ und „Bisherige Preise beibehalten“
- Vorschauen für Regeländerungen, Regel-Löschungen und Mitgliederlöschungen
- Spieltage anlegen, bearbeiten, sortieren und endgültig löschen
- Beitragspflicht je Mitglied für jeden Spieltag individuell ändern
- Highlights mit konkreten Werten erfassen, bearbeiten und löschen
- mehrere Highlights in einem Vorgang anlegen (`Anzahl`, Standard 1)
- Einzel- und Doppel-Shortlegs, auch als Mehrfachanlage mit denselben Werfern
- Kennzeichnung von Highlights ohne gültige Preisregel und unvollständiger Summen
- Kennzeichnung beibehaltener Preise und historischer Werfer
- automatische Beitragsberechnung in Integer-Cent
- Saisonübersicht, Mitgliederabrechnung, Spieltagsabrechnung und Statistiken
- PDF-Exporte: Saisongesamtabrechnung, einzelner Spieltag, Mitgliederstatistik, Saisonübersicht mit allen Highlights
- Light- und Dark-Theme mit lokal gespeicherter Auswahl
- zurückhaltendes, desktoporientiertes Design
- automatisches, transaktionales Speichern
- portable `.hkc`-Dateien

### 7.2 Nicht Bestandteil von Version 1.2.0

- Zahlungsverwaltung (erfasste Zahlungen, Teilzahlungen, offene Forderungen, Guthaben, Stornierungen)
- allgemeine Anwesenheitskontrolle (keine Erfassung einzelner Spiele, Matches oder Legs)
- separates Änderungsprotokoll / Audit-Log
- Excel-Import
- Online-Synchronisierung
- Mehrbenutzer-Bearbeitung derselben Datei zur gleichen Zeit
- Benutzerkonten und Rollen
- Cloud-Backup
- Ligaspielstände oder Matchverwaltung
- automatische Erkennung von Highlights
- Anbindung an Dart-Scoring-Software
- mobile App
- mehrere Saisons innerhalb einer `.hkc`-Datei
- dauerhafte, unveränderliche Preis-Historie (die Preis-Beibehaltung ist ausdrücklich nur eine vorübergehende Momentaufnahme)

## 8. Qualitätsziele

- einfache Bedienung auch für technisch weniger versierte Benutzer
- klare, zurückhaltende und aufgeräumte Desktop-Oberfläche in Light und Dark Mode
- schnelle Eingabe vieler Highlights mit konkreten Werten
- korrekte und nachvollziehbare Geldberechnung
- transparente, automatische Neuberechnung bei Preisänderungen mit bewusster Option zur vorübergehenden Preis-Beibehaltung
- robuste Speicherung, verlustfreie Migrationen und verständliche Fehlerbehandlung
- gute Testabdeckung der Abrechnungs-, Migrations- und Löschlogik
- keine unnötige Komplexität
- vollständig deutsche Oberfläche und deutsche Zahlen-/Datumsformate
