# Highlightkasse 1.2.0

Highlightkasse ist eine offlinefähige Desktop-Anwendung für die
mannschaftsinterne Darts-Highlightkasse einer Liga-Saison. Sie berechnet
ausschließlich Soll-/Beitragsbeträge. Zahlungen, offene Forderungen oder
Guthaben werden nicht erfasst.

**Eine `.hkc`-Datei entspricht genau einer Saison.** Die Datei enthält
Mitglieder, Preisregeln, Spieltage, Highlights und alle Auswertungen. Sie ist
portabel und kann kopiert, gesichert oder an ein anderes Gerät weitergegeben
werden.

> **Versionsstand:** Die Dokumentation beschreibt den Funktionsstand 1.2.0.
> Die technische Versionsnummer ist in `package.json`, `package-lock.json`,
> `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` und den Cargo-Lockdateien
> konsistent auf `1.2.0` gesetzt.

## Was ist neu in 1.2.0

- **Mannschaft nachträglich umbenennen:** Der Profilname lässt sich über die
  Kopfzeile ändern. Der Speicherort der `.hkc`-Datei bleibt dabei unverändert.
- **Mehrere Highlights in einem Vorgang:** Der Dialog „Highlight hinzufügen“
  hat ein Feld **Anzahl** (Standard 1). Bei Doppel-Shortlegs entstehen daraus
  mehrere eigenständige Ereignisse mit denselben zwei Werfern.
- **Beitragspflicht je Spieltag:** In der Spieltagsansicht lässt sich für jedes
  Mitglied mit vorhandenem Spieltag-Snapshot festlegen, ob es an genau diesem
  Spieltag beitragspflichtig ist. Abgewählte Mitglieder zahlen keinen Beitrag,
  bleiben aber als Werfer wählbar.
- **Preisliste:** Die Ausrichtung der Tabellenzeilen wurde korrigiert; die
  Bereichszelle nutzt wieder die reguläre Tabellenstruktur.

## Was ist neu in 1.1.0

- **Persistenz-Schema V2:** Bestehende `.hkc`-Dateien der Schema-Version 1
  werden beim Öffnen mit Sicherungskopie auf Version 2 migriert.
- **Historische Werfer:** Wird ein Mitglied endgültig gelöscht, können seine
  Highlights mit dem damaligen Werfernamen erhalten bleiben. Doppel-Shortlegs
  bleiben auch dann ein Ereignis, wenn einer oder beide Werfer gelöscht wurden.
- **Vorübergehende Preis-Beibehaltung:** Bei einer Preisregeländerung kann der
  bisherige Preis betroffener Highlights bewusst beibehalten werden. Eine
  spätere vollständige Neuberechnung beendet diese Beibehaltung wieder.
- **Drei Strategien beim Löschen einer Preisregel:** Highlights löschen,
  Highlights neu bewerten oder bisherige Preise beibehalten.
- **Zwei Löschstrategien für Mitglieder:** „Mitglied und alle Highlights
  löschen“ oder „Mitglied löschen, Highlights behalten“. Die Archivierung mit
  Austrittsoption A/B bleibt unverändert bestehen.
- **Light- und Dark-Theme:** Zentrale Umschaltung in Startansicht und
  Hauptleiste; die Auswahl wird lokal gespeichert.
- **Zurückhaltendes Design:** Neutralere Farben, flachere Flächen, kompaktere
  Tabellen und reduzierte Rundungen.

## Installation unter Windows 10/11

Voraussetzungen:

- Windows 10 (64 Bit, ab Version 21H2) oder Windows 11 (64 Bit)
- ca. 300 MB freier Speicher für die Installation
- keine Internetverbindung erforderlich

Installation:

1. Den Installer aus dem GitHub-Actions-Artefakt bzw. dem GitHub-Release
   starten, z. B. `Highlightkasse_<Version>_x64-setup.exe` (NSIS).
   Die Versionsnummer im Dateinamen entspricht der technischen
   Projektversion (1.2.0).
2. Der Installer richtet die Anwendung für den aktuellen Benutzer ein. Eine
   Administratorfreigabe ist nicht erforderlich.
3. Die WebView2-Laufzeit ist im Installer offline enthalten. Windows 11 bringt
   sie zusätzlich bereits mit.
4. Highlightkasse anschließend über das Startmenü öffnen.

> Der Windows-Build wird über GitHub Actions erzeugt und als
> Workflow-Artefakt bereitgestellt. Ein lokaler Windows-Build ist für die
> Entwicklung nicht erforderlich. Siehe `BUILD_WINDOWS.md`.

> Der Installer ist nicht signiert. Windows SmartScreen kann deshalb beim
> ersten Start eine Bestätigung verlangen. Das ist bei einem selbst erstellten,
> nicht signierten Installer normal.

## Erste Schritte

### Neue Mannschaft anlegen

1. „Neue Mannschaft“ wählen.
2. Profilname eingeben (Pflicht), optional eine Saisonbezeichnung.
3. Einen Speicherort für die `.hkc`-Datei wählen.
4. Die leere Saison wird sofort geöffnet.

Die Datei wird nach jeder Änderung automatisch gespeichert. Es gibt bewusst
keinen manuellen Speichern-Button.

### Bestehende Mannschaft öffnen

1. „Bestehende Mannschaft öffnen“ wählen.
2. Eine vorhandene `.hkc`-Datei auswählen.
3. Die Datei wird geprüft und geöffnet. Eine Datei der Schema-Version 1 wird
   automatisch auf Schema-Version 2 migriert; vorher wird eine
   `.backup-*.bak`-Sicherung angelegt.

Zuletzt geöffnete Profile erscheinen auf der Startansicht und können dort
direkt geöffnet werden. Diese Liste ist nur ein Bedienkomfort und enthält keine
Saison-Daten.

## Bedienung

- **Gesamtübersicht:** Saisonabrechnung je Mitglied, Spieltagsübersicht,
  Filter und Statistik sowie die vier PDF-Exporte.
- **Kopfzeile:** Über „Mannschaft umbenennen“ lässt sich der Profilname
  nachträglich ändern; der Speicherort der `.hkc`-Datei bleibt unverändert.
- **Mitglieder:** Mitglieder anlegen, bearbeiten und archivieren
  (Austrittsoption A oder B), reaktivieren oder endgültig löschen. Beim
  endgültigen Löschen wird gewählt, ob die zugehörigen Highlights mitgelöscht
  oder mit historischem Werfernamen behalten werden.
- **Preisliste:** Preisregeln je Kategorie anlegen, bearbeiten, deaktivieren,
  reaktivieren und löschen. Bei Änderungen mit betroffenen Highlights wird
  zwischen „Alle Highlights aktualisieren“ und „Bisherige Preise beibehalten“
  entschieden. Beim Löschen stehen drei Strategien zur Verfügung.
- **Spieltage:** Spieltage anlegen, sortieren, Highlights erfassen und
  Doppel-Shortlegs als ein Ereignis mit zwei Werfern verwalten. Im Dialog
  „Highlight hinzufügen“ legt das Feld **Anzahl** mehrere eigenständige
  Ereignisse auf einmal an; bei Doppel-Shortlegs bleiben die zwei Werfer je
  Ereignis gleich. Beibehaltene Preise und historische Werfer gelöschter
  Mitglieder werden gekennzeichnet.
- **Theme:** Über den Umschalter in der Startansicht bzw. der oberen Leiste
  wird zwischen Light und Dark Mode gewechselt. Light ist der Standard; die
  Auswahl wird lokal unter `highlightkasse.theme.v1` gespeichert. Sie ist
  Bestandteil des Rechners, nicht der `.hkc`-Datei.

Ein Doppel-Shortleg hat genau zwei Abrechnungsoptionen:

- **Option A – beide Werfer befreit:** Beide Werfer zahlen nichts, die übrigen
  beitragspflichtigen Mitglieder zahlen den vollen Preis.
- **Option B – Hälfte je Werfer:** Beide Werfer zahlen jeweils die aufgerundete
  Hälfte, die übrigen den vollen Preis.

### Beitragspflicht je Spieltag

Am Ende der Spieltagsansicht steht der Bereich **„Beitragspflicht an diesem
Spieltag“**. Er zeigt eine Checkbox für jedes Mitglied, für das am Spieltag ein
`GameDayMember`-Snapshot existiert:

- **Angehakt:** Das Mitglied ist an diesem Spieltag beitragspflichtig.
- **Nicht angehakt:** Das Mitglied zahlt an diesem Spieltag keinen Beitrag.
  Es bleibt aber als Werfer auswählbar und kann weiterhin Highlights erzielen.
- **Standard:** Neue Spieltage übernehmen aktive Mitglieder sowie archivierte
  Mitglieder mit Austrittsoption A mit angehakter Checkbox. Archivierte
  Mitglieder mit vorhandenem Option-A-Snapshot werden in der Liste mit
  „ehemaliges Mitglied“ angezeigt.
- **Geltungsbereich:** Die Änderung betrifft ausschließlich den geöffneten
  Spieltag und wird sofort gespeichert.
- **Spätere Mitglieder:** Nachträglich angelegte Mitglieder erhalten keinen
  Eintrag in älteren Spieltagen und erscheinen dort auch nicht in dieser Liste.
  Die Namen stammen aus dem damaligen Snapshot, nicht aus dem aktuellen
  Mitgliedsnamen.
- **Preise:** Änderungen an der Beitragspflicht verändern keine
  Preiszuordnungen und keine beibehaltenen Preise.

## Preise, Regeln und Historie

- Normalerweise wird kein Preis am Highlight gespeichert. Der Preis wird aus
  der aktuell zugeordneten Preisregel abgeleitet.
- Wählt der Benutzer bei einer Regeländerung „Bisherige Preise beibehalten“,
  hält das betroffene Highlight seine bisherige Regelzuordnung und seinen
  bisherigen Preis als vorübergehende Momentaufnahme fest.
- Eine spätere vollständige Neuberechnung – etwa durch „Alle Highlights
  aktualisieren“ oder durch „Highlights neu bewerten“ nach einer
  Regel-Löschung – entfernt diese Beibehaltung wieder.
- Eine geänderte Highlight-Wertangabe beendet die Beibehaltung ebenfalls, weil
  der neue Wert nicht mehr zur bisherigen Zuordnung gehört.
- Wird eine Preisregel gelöscht und „Bisherige Preise beibehalten“ gewählt,
  bleiben die betroffenen Preise gültig, auch wenn die Regel nicht mehr
  existiert.
- Kann ein Highlight keiner gültigen Regel zugeordnet werden, wird es als
  „keine gültige Preisregel“ gekennzeichnet; die betroffenen Summen gelten als
  unvollständig.

## Datensicherung und Weitergabe

- **Sicherung:** Die `.hkc`-Datei regelmäßig an einen anderen Ort kopieren
  (z. B. USB-Stick oder Netzlaufwerk). Die Anwendung legt vor Migrationen und
  vor dem Überschreiben einer vorhandenen Datei zusätzlich eine
  `.backup-*.bak`-Datei an.
- **Weitergabe:** Einfach die `.hkc`-Datei kopieren und auf dem Zielgerät über
  „Bestehende Mannschaft öffnen“ auswählen. Es werden keine weiteren Dateien
  oder Konten benötigt.
- **Kein Cloud-Zwang:** Alle Daten liegen lokal in der gewählten `.hkc`-Datei.

## PDF-Exporte

In der Gesamtübersicht stehen vier lokale PDF-Exporte bereit:

1. Gesamtabrechnung der Saison
2. Mitgliederstatistik
3. Saisonübersicht mit allen Highlights
4. Spieltagsbericht für einen ausgewählten Spieltag

Die PDFs werden vollständig offline erzeugt, enthalten deutsche Datums- und
Euroformate und werden über einen nativen Speichern-Dialog abgelegt.
Beibehaltene Preise und Highlights ohne gültige Preisregel werden im PDF
nachvollziehbar ausgewiesen.

## Systemvoraussetzungen

- Windows 10/11 (64 Bit) für die Auslieferung
- WebView2-Laufzeit (im Installer enthalten)
- Entwicklung und Tests finden unter Fedora/Linux statt; der Windows-Build
  läuft über GitHub Actions.
- Die offizielle Auslieferung ist auf Windows ausgerichtet.

## Dokumentation

- `README_DEVELOPER.md` – Entwicklung, Architektur und Tests
- `BUILD_WINDOWS.md` – Windows-Build und Release über GitHub Actions
- `KNOWN_LIMITATIONS.md` – bekannte Einschränkungen
- `OPEN_POINTS.md` – offene technische Punkte
- `BUSINESS_RULES.md` – verbindliche fachliche Regeln
- `UI_DESIGN.md`, `DATA_MODEL.md`, `TECHNICAL_REQUIREMENTS.md`,
  `TEST_PLAN.md` – Spezifikation
- `docs/WORKLOG_1.1.0.md` – Arbeitsprotokoll der Version 1.1.0
- `docs/PLAN_1.2.0.md` – Umsetzungsstand und manuelle Prüfliste für 1.2.0
