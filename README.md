# Highlightkasse 1.0.0

Highlightkasse ist eine offlinefähige Desktop-Anwendung für die
mannschaftsinterne Darts-Highlightkasse einer Liga-Saison. Sie berechnet
ausschließlich Soll-/Beitragsbeträge. Zahlungen, offene Forderungen oder
Guthaben werden nicht erfasst.

**Eine `.hkc`-Datei entspricht genau einer Saison.** Die Datei enthält
Mitglieder, Preisregeln, Spieltage, Highlights und alle Auswertungen. Sie ist
portabel und kann kopiert, gesichert oder an ein anderes Gerät weitergegeben
werden.

## Installation unter Windows 10/11

Voraussetzungen:

- Windows 10 (64 Bit, ab Version 21H2) oder Windows 11 (64 Bit)
- ca. 300 MB freier Speicher für die Installation
- keine Internetverbindung erforderlich

Installation:

1. Den Installer aus dem Auslieferungspaket starten:
   `Highlightkasse_1.0.0_x64-setup.exe` (NSIS) oder
   `Highlightkasse_1.0.0_x64_en-US.msi` (MSI).
2. Der Installer richtet die Anwendung für den aktuellen Benutzer ein. Eine
   Administratorfreigabe ist nicht erforderlich.
3. Die WebView2-Laufzeit ist im Installer offline enthalten. Windows 11 bringt
   sie zusätzlich bereits mit.
4. Highlightkasse anschließend über das Startmenü öffnen.

> Der Installer ist in dieser Umgebung nicht signiert. Windows SmartScreen kann
> deshalb beim ersten Start eine Bestätigung verlangen. Das ist bei einem
> selbst erstellten, nicht signierten Installer normal.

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
3. Die Datei wird geprüft und geöffnet.

Zuletzt geöffnete Profile erscheinen auf der Startansicht und können dort
direkt geöffnet werden. Diese Liste ist nur ein Bedienkomfort und enthält keine
Saison-Daten.

## Bedienung

- **Gesamtübersicht:** Saisonabrechnung je Mitglied, Spieltagsübersicht,
  Filter und Statistik sowie die vier PDF-Exporte.
- **Mitglieder:** Mitglieder anlegen, bearbeiten, archivieren und reaktivieren.
- **Preisliste:** Preisregeln je Kategorie anlegen, bearbeiten, deaktivieren und
  löschen. Änderungen berechnen alle vorhandenen Highlights neu.
- **Spieltage:** Spieltage anlegen, sortieren, Highlights erfassen und
  Doppel-Shortlegs als ein Ereignis mit zwei Werfern verwalten.

Ein Doppel-Shortleg hat genau zwei Abrechnungsoptionen:

- **Option A – beide Werfer befreit:** Beide Werfer zahlen nichts, die übrigen
  beitragspflichtigen Mitglieder zahlen den vollen Preis.
- **Option B – Hälfte je Werfer:** Beide Werfer zahlen jeweils die aufgerundete
  Hälfte, die übrigen den vollen Preis.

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

## Systemvoraussetzungen

- Windows 10/11 (64 Bit) für die Auslieferung
- WebView2-Laufzeit (im Installer enthalten)
- Linux-Builds sind für die Entwicklung möglich; die offizielle Auslieferung
  ist auf Windows ausgerichtet.

## Dokumentation

- `README_DEVELOPER.md` – Entwicklung, Architektur und Tests
- `BUILD_WINDOWS.md` – Windows-Build und Auslieferung
- `KNOWN_LIMITATIONS.md` – bekannte Einschränkungen
- `OPEN_POINTS.md` – offene technische Punkte
- `BUSINESS_RULES.md` – verbindliche fachliche Regeln
- `UI_DESIGN.md`, `DATA_MODEL.md`, `TECHNICAL_REQUIREMENTS.md`,
  `TEST_PLAN.md` – Spezifikation
