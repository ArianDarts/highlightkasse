# OPENCODE_PROMPTS – Arbeitsanweisungen für die schrittweise Umsetzung

> **Historischer Hinweis:** Dieses Dokument protokolliert die schrittweise
> Umsetzung der Basisversion 1.0.0. Die Arbeitspakete WP1–WP12 der Version
> 1.1.0 sind in `docs/WORKLOG_1.1.0.md` dokumentiert. Aussagen wie „keine
> dauerhaft festgeschriebenen Preise“ oder „Mitglieder werden nicht physisch
> entfernt“ beschreiben den Stand der Basisversion und werden durch die
> aktuellen Dokumente ergänzt: Seit 1.1.0 gibt es eine ausdrücklich gewählte,
> vorübergehende Preis-Beibehaltung, drei Regel-Löschstrategien und eine
> endgültige Mitgliedslöschung mit zwei Strategien. Maßgeblich sind immer
> `BUSINESS_RULES.md`, `DATA_MODEL.md`, `UI_DESIGN.md`,
> `TECHNICAL_REQUIREMENTS.md` und `TEST_PLAN.md` in ihrer aktuellen Fassung.

## Vorbereitungen

1. Alle Markdown-Dokumente liegen im Projektordner.
2. OpenCode im Projektordner starten.
3. Die Dokumente in der Reihenfolge aus `README_START_HIER.md` lesen.
4. Die Arbeitspakete einzeln bearbeiten. Nicht alle Prompts auf einmal senden.
5. Nach jedem Arbeitspaket Tests ausführen, Ergebnisse berichten und auf Freigabe warten.

**Verbindliche Grundlage:** `BUSINESS_RULES.md` ist die fachliche Wahrheit. `DATA_MODEL.md`, `UI_DESIGN.md`, `TECHNICAL_REQUIREMENTS.md` und `TEST_PLAN.md` müssen dazu konsistent bleiben. Die Entscheidungen Q-01 bis Q-08 sind verbindlich; es verbleiben keine offenen fachlichen Fragen.

**Ausdrücklich nicht Bestandteil von Version 1:**

- Zahlungsverwaltung (keine erfassten Zahlungen, Teilzahlungen, offenen Forderungen, Guthaben, Stornierungen)
- allgemeine Anwesenheitskontrolle (keine Erfassung einzelner Spiele, Matches oder Legs)
- separates Änderungsprotokoll / Audit-Log
- Excel-Import
- mehrere Saisons innerhalb einer `.hkc`-Datei
- Online-Synchronisierung oder Mehrbenutzerbetrieb
- Spieltagsstatus „offen“/„abgeschlossen“
- dauerhaft festgeschriebene Highlight-Preise / Preis-Snapshots

---

## Prompt 1 – Anforderungen vollständig verstehen (historisch, bereits abgeschlossen)

Dieser Schritt ist abgeschlossen. Die damalige Analyse ist nicht mehr die aktuelle Arbeitsgrundlage. Verwende ausschließlich die nach Prompt 1.5 aktualisierten Dokumente.

Wichtige Leitpunkte für die weitere Arbeit:

- Einzel-Highlight: Der Werfer zahlt für sein eigenes Ereignis nichts; alle anderen beitragspflichtigen Mitglieder zahlen den vollen Pro-Kopf-Preis.
- Doppel-Shortleg: genau zwei unterschiedliche Werfer, ein Ereignis, Option A oder B.
- Abwesenheit befreit nicht von der Beitragspflicht; es gibt keine allgemeine Anwesenheitskontrolle.
- Jede Änderung an Preisen oder Wertebereichen berechnet alle vorhandenen Highlights über alle Spieltage hinweg neu; es gibt keine dauerhaft festgeschriebenen alten Preise.
- Mitglieder werden mit Austrittsoption A oder B archiviert; die Historie bleibt erhalten.
- Historische Mitglieder, Highlights und Namen müssen erhalten bleiben, außer bei ausdrücklich bestätigter endgültiger Spieltagslöschung.
- Geldberechnung erfolgt in Integer-Cent.
- Mehrere portable Mannschaftsdateien sind voneinander unabhängig; eine Datei entspricht genau einer Saison.
- Es gibt keinen Spieltagsstatus „offen“/„abgeschlossen“.
- Es gibt keine Zahlungsverwaltung, kein Änderungsprotokoll und keinen Excel-Import.

---

## Prompt 1.5 – Fachliche Entscheidungen einarbeiten und Spezifikation finalisieren (bereits abgeschlossen)

```text
Die fachlichen Entscheidungen W-01 bis W-33 sowie Q-01 bis Q-08 sind in die Dokumente eingearbeitet. Die Spezifikation ist die verbindliche Grundlage für die Implementierung.

Wichtige Ergebnisse:
- Eine .hkc-Datei = genau eine Saison.
- Keine Zahlungsverwaltung; nur Beitrags-/Sollberechnung.
- Jedes Highlight mit konkretem Wert.
- Doppel-Shortleg: ein Ereignis, zwei Werfer, genau zwei Optionen (beide befreit oder beide zahlen die Hälfte) pro Spieltag; Option B rundet jeden halben Betrag auf den nächsten Cent auf.
- Mitglieder werden archiviert/gelöscht, nicht physisch entfernt; Archivierung mit Option A („Beitrag für alles“) oder B („Nur gespielte Spieltage“); Reaktivierung möglich.
- Es gibt keinen Spieltagsstatus „offen“/„abgeschlossen“.
- Spieltage sind endgültig löschbar (mit Warnung und Kaskade).
- Jede Preis-/Bereichsänderung berechnet alle Highlights neu; keine dauerhaft gespeicherten alten Preise.
- Nicht zuordenbare Highlights werden als „keine gültige Preisregel“ markiert; betroffene Summen gelten als unvollständig.
- Regel-Löschung mit Popup: betroffene Highlights ebenfalls löschen oder behalten (und neu auswerten).
- Kein Änderungsprotokoll, kein Excel-Import.
- Geld nur Integer-Cent; deutsche Formate.
- Q-01 bis Q-08 sind entschieden. Es verbleiben keine offenen fachlichen Fragen.

Es wurde kein Programmcode geschrieben und kein Projekt initialisiert.
```

---

## Prompt 2 – Architektur und Projektgrundgerüst

```text
Setze jetzt ausschließlich das erste technische Arbeitspaket um: Architektur und Projektgrundgerüst.

Verwende grundsätzlich Tauri 2, React, TypeScript, Vite und SQLite. Falls du abweichen möchtest, begründe das zuerst und warte auf Freigabe.

Erstelle:
- lauffähiges Tauri-Projekt
- React-/TypeScript-Oberfläche
- grundlegendes Layout mit linker Navigation
- leere Seiten für Gesamtübersicht, Mitglieder, Preisliste und Spieltage
- Profil-Startansicht mit „Neue Mannschaft“ und „Bestehende Mannschaft öffnen“
- Projektstruktur für Domain, Application Services, Persistence und UI
- Testkonfiguration
- README mit Entwicklungsstart und Build-Befehlen

Noch keine vollständige Abrechnungslogik und keine umfangreichen UI-Funktionen implementieren.

Beachte:
- Windows 11 und möglichst Windows 10
- Linux als späteres Buildziel offen halten
- keine Zahlungsverwaltung
- kein Änderungsprotokoll
- kein Excel-Import
- keinen Spieltagsstatus „offen“/„abgeschlossen“
- keine dauerhaft gespeicherten Highlight-Preise

Führe die verfügbaren Tests und den Entwicklungsstart aus. Berichte:
- angelegte Dateien/Struktur
- getroffene Architekturentscheidungen
- ausgeführte Befehle
- Testergebnisse
- bekannte Probleme

Arbeite nur an diesem Arbeitspaket.
```

---

## Prompt 3 – Domainmodell und Beitragsberechnung

```text
Implementiere jetzt die fachliche Domain-Schicht und ihre automatisierten Tests.

Lies BUSINESS_RULES.md, DATA_MODEL.md und TEST_PLAN.md erneut vollständig.

Implementiere zunächst ohne komplexe UI:
- Geld als Integer-Cent, deutsche Parse-/Formatfunktionen
- Preisregeln mit Kategorien, nicht überlappenden Wertebereichen, 0,00 € und negativen Werten
- konkrete Highlight-Werte
- Mitglieder und Mitglieder-Snapshots pro Spieltag (inklusive is_liable)
- Archivierung mit Austrittsoption A („Beitrag für alles“) und B („Nur gespielte Spieltage“, zeitbasiert bis zum Ausscheiden)
- Spieltage ohne Statusfeld, mit Position und Doppel-Shortleg-Voreinstellung
- Einzel-Highlight-Ereignisse
- Doppel-Shortleg-Ereignisse mit genau zwei unterschiedlichen Werfern
- Abrechnung Option A und Option B
- Aufrundung jedes halben Betrags auf den nächsten vollen Cent
- zentrale Preiszuordnungsfunktion (Kategorie, Wert, Regelbestand) mit nullable rule_id
- automatische Neuberechnung aller Highlights bei Preis- oder Bereichsänderungen
- zentrale Berechnung von Beiträgen pro Mitglied und Highlight
- Soll je Mitglied und Spieltag sowie Saison-Soll
- Highlight-Anzahlen: Doppel in der Gesamtstatistik einmal, persönlich für beide Werfer je einmal
- Berücksichtigung nicht beitragspflichtiger Werfer gemäß BUSINESS_RULES.md
- Umgang mit Highlights ohne gültige Preisregel (kein Beitrag, Summen unvollständig)

Schreibe umfassende Unit-Tests anhand TEST_PLAN.md §1–§7.

Wichtig:
- Keine Geschäftslogik in React-Komponenten.
- Keine Fließkommazahlen für Geld.
- Ein Doppel-Shortleg ist ein Ereignis, nicht zwei.
- Keine allgemeine Anwesenheitsprüfung und keine Erfassung einzelner Spiele, Matches oder Legs.
- Keine stillschweigende Preisregel-Auswahl, wenn kein oder mehrere Treffer existieren.
- Keine dauerhaft gespeicherten Highlight-Preise.
- Keine Zahlungsverwaltung.
- Kein Änderungsprotokoll.
- Alle fachlichen Fragen sind geklärt; keine eigenmächtigen Regeländerungen.

Führe alle Tests aus. Wenn Tests fehlschlagen, behebe die Ursache und führe sie erneut aus. Berichte anschließend die Implementierung und Testergebnisse.
```

---

## Prompt 4 – SQLite und portable Mannschaftsdateien

```text
Implementiere jetzt die Persistenz und Profilverwaltung.

Lies DATA_MODEL.md und TECHNICAL_REQUIREMENTS.md erneut.

Anforderungen:
- ein Mannschaftsprofil pro SQLite-Datei, eine Saison pro Datei
- eigene Dateiendung .hkc
- neues Profil erstellen
- vorhandene .hkc-Datei öffnen
- Profil schließen und wechseln; immer nur eine Saison gleichzeitig geöffnet
- Daten vollständig in der jeweiligen Datei speichern
- Schema-Version und Datenbankmigrationen
- Transaktionen für zusammenhängende Änderungen
- Integritätsprüfung beim Öffnen
- verständliche Fehlerbehandlung
- keine Datenvermischung zwischen Profilen
- automatisches, unmittelbares Speichern; kein manueller Speichern-Button
- endgültige Spieltagslöschung mit Kaskade auf Snapshots, Highlights und Werferzuordnungen
- Regel-Löschung setzt HighlightEvent.rule_id auf NULL; es gibt keine Preis-Snapshots
- Massen-Neuberechnungen nach Preisänderungen transaktional ausführen
- keine Spieltagsstatus-Spalte
- keine Zahlungstabellen, kein Änderungsprotokoll

Implementiere Repositories und Services sauber getrennt von der UI.

Erstelle Integrationstests:
1. Profil erstellen
2. Daten speichern
3. schließen
4. erneut öffnen
5. Daten vergleichen
6. zweites Profil öffnen und Isolation prüfen
7. Spieltag mit Daten endgültig löschen und Kaskade prüfen
8. beschädigte/inkompatible Datei prüfen
9. Preisregel löschen mit „Highlights behalten“ und anschließender Neuberechnung prüfen
10. Preisregel löschen mit „Highlights ebenfalls löschen“ prüfen

Überschreibe niemals eine vorhandene Profil-Datei ohne ausdrückliche Bestätigung. Erstelle vor Migrationen eine Sicherungskopie, soweit technisch möglich.

Führe Tests aus und berichte Ergebnisse.
```

---

## Prompt 5 – Mitglieder und Preisliste

```text
Implementiere jetzt die vollständigen Oberflächen und Abläufe für die Reiter „Mitglieder“ und „Preisliste“.

Mitglieder:
- Mitglieder hinzufügen und bearbeiten
- Mitglieder löschen/archivieren mit genau zwei Optionen:
  A. Beitrag für alles: bleibt für alle bestehenden und künftigen Spieltage beitragspflichtig
  B. Nur gespielte Spieltage: bleibt für alle Spieltage bis zum Ausscheiden beitragspflichtig, nicht aber für danach angelegte Spieltage
- keine Erfassung einzelner Spiele, Matches oder Legs; kein Feld has_played
- Vorschau der Auswirkungen
- bestehende Spieltage bei Option A anpassen (is_liable = 1); bei Option B bleiben bestehende Spieltage unverändert
- historische Highlights und Namen erhalten
- Mitglieder reaktivieren; bestehende Spieltage bleiben unverändert
- Mitglieder-Snapshots pro Spieltag respektieren
- archivierte Mitglieder erscheinen nicht im Mitglieder-Raster und nicht in der Werferauswahl
- keine allgemeine Anwesenheitskontrolle
- keine Zahlungsverwaltung

Preisliste:
- Kategorien Highscore, Highfinish, Shortleg
- beliebig viele Regeln je Kategorie
- Eingabe von Untergrenze, Obergrenze und Preis pro beitragspflichtigem Mitglied
- 0,00 € erlaubt; negative Werte nicht
- keine Bereichsüberschneidungen innerhalb einer Kategorie, auch für inaktive Regeln
- Euro-Eingabe und interne Cent-Speicherung
- Regeln deaktivieren/reaktivieren; inaktive Regeln gelten nicht für neue Highlights, bestehende Highlights auf inaktiven Regeln bleiben bearbeitbar
- Regeln löschen; bei betroffenen Highlights Popup mit genau zwei Auswahlmöglichkeiten:
  1. zugehörige Highlights ebenfalls löschen
  2. zugehörige Highlights behalten und neu auswerten
- Preis-/Bereichsänderung:
  - vor dem Speichern alle betroffenen Highlights über alle Spieltage hinweg ermitteln
  - wenn keine betroffen sind: direkt speichern
  - wenn betroffen: Popup mit Anzahl der Ereignisse, betroffenen Spieltagen und finanziellen Auswirkungen
  - nach Bestätigung automatische Neuberechnung aller Highlights (nicht optional)
  - keine Option „nur zukünftige Highlights ändern“
  - Highlights, die keiner gültigen Regel mehr zugeordnet werden können, als „keine gültige Preisregel“ markieren
- keine Zahlungsverwaltung
- kein Änderungsprotokoll

Arbeite die Dialoge und Validierungen sorgfältig aus. Füge Tests für die kritischen Fälle hinzu. Führe die Tests aus und berichte.
```

---

## Prompt 6 – Spieltage und Highlight-Erfassung

```text
Implementiere jetzt den Reiter „Spieltage“ und die vollständige Spieltagsdetailansicht.

Spieltage:
- Spieltag anlegen
- Name ist Pflicht; Datum, Gegner, Heim/Auswärts, Uhrzeit und Notiz optional
- mehrere Spieltage dürfen denselben Namen haben
- automatische fortlaufende Nummer/Reihenfolge; Reihenfolge nachträglich änderbar
- Reihenfolge hat keinen Einfluss auf Berechnungen
- Spieltag öffnen und bearbeiten
- keinen Status „offen“/„abgeschlossen“ und keine Abschluss-Aktion implementieren
- Spieltag endgültig löschen; bei vorhandenen Daten deutliche Warnung und zusätzliche Bestätigung; Kaskade auf alle zugehörigen Daten

Spieltagsdetail:
- oben Spieltagsinformationen
- oben eine Abrechnungstabelle aller beitragspflichtigen Mitglieder mit Soll und eigenen Highlights
- archivierte Mitglieder mit Austrittsoption A erscheinen als beitragspflichtig, auch wenn sie nicht im Raster stehen
- archivierte Mitglieder mit Austrittsoption B erscheinen in der Abrechnungsliste der Spieltage bis zum Ausscheiden als beitragspflichtig
- dynamisches Mitglieder-Highlight-Raster als Übersicht
- Ereignisliste mit konkreten Werten als primäre Erfassung
- Highlight hinzufügen, bearbeiten und löschen
- Werte validieren; keine stillschweigende Regelauswahl
- Beträge nach Änderungen neu berechnen
- bei einer Wertänderung die Preiszuordnung neu ermitteln: inaktive zugeordnete Regel bleibt maßgeblich, solange der Wert in ihren Bereich fällt; sonst aktive Regel suchen oder „keine gültige Preisregel“ markieren
- Highlights ohne gültige Preisregel sichtbar kennzeichnen und betroffene Summen als unvollständig ausweisen
- Werferauswahl: nur nicht archivierte Mitglieder; auch nachträglich angelegte Mitglieder sind wählbar; Name zum Auswahlzeitpunkt am Highlight speichern
- keine Zahlungsverwaltung; keine Anzeige von bezahlt/offen/Guthaben

Einzel-/Doppel-Steuerung:
- Highscore und Highfinish sind immer Einzel und genau einem Werfer zugeordnet
- Shortlegs können Einzel oder Doppel sein
- im Doppelmodus einen eigenen Bereich unterhalb des Einzelrasters anzeigen
- pro Doppel-Shortleg genau zwei verschiedene Mitglieder auswählen
- Doppel-Shortleg bleibt ein einziges Ereignis
- Doppel-Shortleg nur bei Shortleg
- Abrechnungsoption mit genau zwei Möglichkeiten unterhalb des Rasters: beide Werfer befreit oder beide zahlen die Hälfte
- gewählte Option als Voreinstellung für künftige Spieltage übernehmen
- Änderung der Spieltagseinstellung berechnet alle bereits erfassten Doppel-Shortlegs dieses Spieltags neu
- einzelne Doppel-Shortlegs können nicht von der Spieltagseinstellung abweichen
- bei Option B jeden halben Betrag auf den nächsten vollen Cent aufrunden

Die Oberfläche muss auch mit mehr als sieben Mitgliedern und beliebig vielen Preisregeln funktionieren. Keine fest codierten Tabellenmaße.

Sorge dafür, dass die Eingabe schnell und mit Tastatur bedienbar ist. Führe fachliche Tests und UI-nahe Tests aus.
```

---

## Prompt 7 – Gesamtübersicht, Statistik und PDF-Export

```text
Implementiere jetzt die vollständige Gesamtübersicht, die Statistiken und die PDF-Exporte.

Gesamtübersicht:
- saisonweite Mitgliederabrechnung
- Soll gesamt je Mitglied
- Anzahl eigener Highlights
- aktive und ehemalige Mitglieder erkennbar, inklusive Austrittsoption A oder B
- Spieltagsliste mit Nummer, Datum, Gegner, Heim/Auswärts, Uhrzeit, Soll und Highlight-Anzahl (kein Status)
- kompakte Kennzahlen zur gesamten Kasse
- Aufschlüsselung nach Spieltag
- Aufschlüsselung nach Highlight-Art
- Anzahl Highlights ohne gültige Preisregel und Kennzeichnung unvollständiger Summen
- Klick auf Spieltag öffnet die Detailansicht
- keine Zahlungsverwaltung; keine Anzeige von bezahlt/offen/Guthaben

Statistik:
- Anzahl nach Kategorie und Regel
- Anzahl pro Werfer
- Doppel-Shortlegs in der Gesamtstatistik als ein Ereignis
- Doppel-Shortlegs in der persönlichen Statistik für beide Werfer je ein Ereignis
- Filter nach Spieltag, Kategorie und Mitglied
- Highlights ohne gültige Preisregel in den Highlight-Anzahlen enthalten, aber nicht in monetären Summen

PDF:
1. Gesamtabrechnung der Saison
2. Abrechnung einzelner Spieltage
3. Mitgliederstatistiken
4. Saisonübersicht mit allen Highlights
- Mannschaftsname und Saisonbezeichnung
- Mitgliederabrechnung
- Spieltagsübersicht
- Highlight-Statistik
- Sollbeträge
- Erstellungsdatum
- gut lesbares Drucklayout
- deutsche Betrags- und Datumsformate
- Umlaute und Eurozeichen korrekt
- Highlights ohne gültige Preisregel ausgewiesen; unvollständige Summen gekennzeichnet

Prüfe die Summen über alle Spieltage und Mitglieder. Doppel-Shortlegs müssen in der Gesamtstatistik genau einmal gezählt werden.

Füge Tests für Saisonaggregation, Statistikzählung und PDF-Inhalte hinzu. Führe alle Tests aus.
```

---

## Prompt 8 – Feinschliff, Gesamtaudit und Windows-Build

```text
Führe jetzt den UI-Feinschliff, den Gesamtaudit und den Windows-Build durch. Implementiere keine ungefragten neuen Funktionen.

UI-Feinschliff:
- einheitliche Abstände, Typografie und Farben
- verständliche leere Zustände
- klare Fehler- und Bestätigungsdialoge
- Tastaturbedienung
- sinnvolle Fokusführung
- keine abgeschnittenen Tabellen bei vielen Mitgliedern/Regeln
- klare Anzeige von „Gespeichert“, „Speichert …“ und „Speichern fehlgeschlagen“
- kein manueller Speichern-Button
- deutsche Zahlen- und Datumsformate

Gesamtaudit:
1. BUSINESS_RULES.md vollständig erfüllt?
2. TEST_PLAN.md vollständig abgedeckt?
3. Rechenlogik nur zentral implementiert?
4. alle Geldwerte Integer-Cent?
5. jede Preis-/Bereichsänderung berechnet alle Highlights über alle Spieltage neu, ohne dauerhaft gespeicherte alte Preise?
6. nicht zuordenbare Highlights als „keine gültige Preisregel“ markiert, ohne falschen Preis, und Summen als unvollständig gekennzeichnet?
7. Mitgliederarchivierung mit Option A/B korrekt umgesetzt (Option A: bestehende und künftige Spieltage; Option B: bestehende Spieltage bis zum Ausscheiden, keine künftigen)?
8. keine allgemeine Anwesenheitskontrolle und keine Erfassung einzelner Spiele, Matches oder Legs?
9. Doppel-Shortlegs genau ein Ereignis mit zwei Werfern, genau zwei Abrechnungsoptionen?
10. Doppel-Shortleg-Option B mit Aufrundung je Werfer korrekt?
11. Profile voneinander isoliert und portabel?
12. endgültige Spieltagslöschung mit Kaskade korrekt?
13. kein Spieltagsstatus „offen“/„abgeschlossen“ implementiert?
14. keine Zahlungsverwaltung, kein Änderungsprotokoll, kein Excel-Import?
15. PDF-Exporte korrekt?
16. Fehler- und Bestätigungsdialoge vorhanden?
17. keine kritischen Datenverluste oder stillen Überschreibungen?

Führe alle automatisierten Tests aus und ergänze fehlende Tests.

Erstelle anschließend den Windows-Build für Windows 11 und prüfe die realistische Windows-10-Kompatibilität der verwendeten Abhängigkeiten. Erstelle eine klare Anleitung zum Erzeugen des Builds und nenne exakt den Pfad zur fertigen EXE bzw. zum Installer.

Falls du die Anwendung in dieser Umgebung nicht tatsächlich auf Windows testen kannst, sage das ausdrücklich. Behaupte keine Tests, die nicht ausgeführt wurden.

Erstelle außerdem:
- README für Benutzer
- README für Entwickler
- Build-Anleitung
- bekannte Einschränkungen
- Liste offener Punkte (es sollten keine fachlichen offenen Punkte verbleiben)

Beende den Vorgang mit einem ehrlichen Abnahmebericht.
```

---

## Allgemeine Regel für die gesamte Entwicklung

Diesen Zusatz bei Bedarf senden, wenn der Agent zu schnell vorprescht:

```text
Arbeite strikt in kleinen, überprüfbaren Schritten. Ändere nicht gleichzeitig mehrere große Bereiche. Lies die Projektanforderungen vor jeder relevanten Änderung erneut. Erfinde keine Geschäftsregeln. Wenn Anforderungen widersprüchlich oder unvollständig sind, frage nach. Führe nach jeder Änderung passende Tests aus. Behaupte niemals, etwas getestet oder fertiggestellt zu haben, wenn es nicht tatsächlich ausgeführt und überprüft wurde. Erhalte bestehende funktionierende Implementierungen und vermeide unnötige Refactorings.
```
