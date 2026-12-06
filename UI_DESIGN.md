# UI_DESIGN – Oberfläche und Bedienabläufe

## 1. Designziel

Die Anwendung soll wie ein modernes, aufgeräumtes Desktop-Verwaltungsprogramm wirken:

- klare Hierarchie,
- gut lesbare Tabellen,
- dezente Farben,
- keine überladenen Dashboards,
- schnelle Dateneingabe,
- sichtbare Geldbeträge und Zustandsinformationen,
- gute Bedienbarkeit mit Maus und Tastatur.

Keine reine Excel-Kopie, aber die vertraute tabellarische Erfassung soll erhalten bleiben.

**Grundsatz:** Es gibt keine Zahlungsverwaltung. Die Oberfläche zeigt ausschließlich Beitrags-/Sollbeträge. Es gibt keine Eingabefelder für tatsächliche Zahlungen, Teilzahlungen, offene Forderungen oder Guthaben.

**Grundsatz zur Preisberechnung:** Es gibt keine dauerhaft festgeschriebenen alten Preise. Preise werden immer aus den aktuell gültigen Preisregeln abgeleitet. Jede Änderung an Preisen oder Wertebereichen berechnet alle vorhandenen Highlights über alle Spieltage hinweg neu (siehe Abschnitt 6 und 8).

## 2. Startansicht / Profilverwaltung

Beim Start:

- Schaltfläche „Neue Mannschaft erstellen“
- Schaltfläche „Bestehende Mannschaft öffnen“
- Liste zuletzt verwendeter Profile, sofern lokal verfügbar

Neue Mannschaft:

- Mannschafts-/Profilname (Pflicht)
- Speicherort und Dateiname auswählen
- optional Saisonbezeichnung
- anschließend leeres Profil öffnen

Bestehende Mannschaft:

- `.hkc`-Datei auswählen
- Datei prüfen
- Profil öffnen
- bei inkompatibler oder beschädigter Datei verständliche Meldung anzeigen

Innerhalb eines geöffneten Profils muss „Mannschaft wechseln“ bzw. „Profil schließen“ erreichbar sein. Es ist immer nur eine Saison gleichzeitig geöffnet. Beim Öffnen einer anderen Datei wird die aktuelle Datei geschlossen; Daten dürfen nicht vermischt werden.

## 3. Hauptlayout

Linke Seitenleiste mit vier Hauptreitern:

1. Gesamtübersicht
2. Mitglieder
3. Preisliste
4. Spieltage

Profilname und Saisonbezeichnung sind dauerhaft sichtbar. Optional am unteren Rand:

- Profil wechseln
- Export/Backup
- Einstellungen/Info

Ein Speicherstatus zeigt an, ob die letzte Änderung erfolgreich gespeichert wurde (z. B. „Gespeichert“, „Speichert …“, „Speichern fehlgeschlagen“). Es gibt keinen manuellen Speichern-Button.

## 4. Gesamtübersicht

### 4.1 Saisonweite Mitgliederabrechnung

Tabelle:

- Mitglied
- Soll gesamt
- Anzahl eigener Highlights
- Zustand (aktiv/ehemalig)
- ggf. Austrittsoption A oder B bei ehemaligen Mitgliedern

Aktive und ehemalige Mitglieder müssen erkennbar sein. Ehemalige Mitglieder dürfen nicht aus historischen Summen verschwinden.

Es gibt keine Spalten für „bezahlt“, „offen“ oder „Guthaben“.

Ist die Summe wegen mindestens eines Highlights ohne gültige Preisregel unvollständig, wird dies am Sollbetrag bzw. an der Summenzeile klar gekennzeichnet (siehe 4.5).

### 4.2 Spieltagsliste

Tabelle oder Kartenliste:

- Nummer/Reihenfolge
- Name
- Datum
- Gegner
- Heim/Auswärts
- Uhrzeit
- Gesamtbetrag der Mannschaft
- Highlight-Anzahl

Es gibt **keine Statusspalte** und keinen Zustand „offen“/„abgeschlossen“.

Ein Klick auf eine Zeile öffnet die vollständige Spieltagsdetailansicht.

### 4.3 Saison-Kennzahlen

Kompakte Kennzahlen:

- Gesamtbetrag aller Mitglieder
- Anzahl Spieltage
- Anzahl Highlights
- Anzahl Highlights ohne gültige Preisregel (falls größer als 0)
- Aufschlüsselung nach Spieltag
- Aufschlüsselung nach Highlight-Art

Ist der Gesamtbetrag wegen unzugeordneter Highlights unvollständig, wird dies deutlich angezeigt.

### 4.4 Filter und Sortierung

Mindestens nach Datum und Reihenfolge sortierbar. Da eine Datei genau eine Saison abbildet, ist kein Saisonfilter erforderlich. Ein Statusfilter existiert nicht.

### 4.5 Anzeige unvollständiger Summen

Summen, in die mindestens ein Highlight ohne gültige Preisregel einfließt, werden als **„unvollständig“** gekennzeichnet. Zusätzlich wird ein Hinweis mit der Anzahl betroffener Highlights und einem Sprung zu den betroffenen Ereignissen angeboten. Es wird kein Ersatzpreis geschätzt und kein falscher Betrag angezeigt.

## 5. Mitglieder

Mitgliederliste:

- Name
- Zustand aktiv/ehemalig
- Soll gesamt
- Anzahl eigener Highlights
- bei ehemaligen Mitgliedern: Austrittsoption A oder B, Archivierungsdatum
- ggf. Reaktivierungsdatum

Aktionen:

- Mitglied hinzufügen
- Mitglied bearbeiten
- Mitglied archivieren („löschen“ im Sinne der aktiven Verwaltung)
- Mitglied reaktivieren
- Details/Abrechnung ansehen

Beim Hinzufügen:

- Name ist Pflicht
- optional weitere Angaben, solange kein Bedarf besteht
- neue Mitglieder werden nicht automatisch in bereits angelegte Spieltage übernommen
- neue Mitglieder dürfen aber auf bereits angelegten Spieltagen als Werfer ausgewählt werden

Beim Bearbeiten:

- Namensänderungen dürfen historische Anzeigen bereits angelegter Spieltage nicht rückwirkend verändern
- neue Spieltage verwenden den aktuellen Namen

Beim Archivieren (Löschen aus der aktiven Verwaltung):

- Dialog mit genau zwei Optionen:
  - **Option A – Beitrag für alles:** Das Mitglied bleibt für sämtliche bereits angelegten Spieltage beitragspflichtig und auch für alle künftig angelegten Spieltage.
  - **Option B – Nur gespielte Spieltage:** Das Mitglied bleibt für sämtliche bis zu seinem Ausscheiden angelegten Spieltage beitragspflichtig, sofern es zum jeweiligen Spieltag gehört. Für Spieltage, die nach dem Ausscheiden angelegt werden, entfällt die Beitragspflicht. Es ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich.
- Es wird keine Angabe zu einzelnen Spielen, Matches oder Legs abgefragt.
- Vorschau der betroffenen Spieltage und Beitragsauswirkungen anzeigen
- keine historischen Highlights löschen
- nach Bestätigung wird die Beitragspflicht in den bestehenden Spieltagen gemäß der gewählten Option angepasst
- das Mitglied wird aus der aktiven Mitgliederverwaltung entfernt und erscheint nicht mehr im Mitglieder-Raster und nicht mehr in der Werferauswahl

Beim Reaktivieren:

- bisherige Historie bleibt erhalten
- das Mitglied erscheint nur auf neu angelegten Spieltagen wieder automatisch
- bereits angelegte Spieltage bleiben hinsichtlich ihrer Mitglieder und Beitragspflicht unverändert
- die frühere Austrittsoption bleibt als historische Angabe sichtbar

## 6. Preisliste

Drei auswählbare Kategorien:

- Highscore
- Highfinish
- Shortleg

Je Kategorie eine Liste der Regeln:

- Bereich von
- Bereich bis
- Preis pro beitragspflichtigem Mitglied
- Aktivstatus (aktiv/inaktiv)
- Bearbeiten/Löschen

Aktionen:

- Regel hinzufügen
- Regel bearbeiten
- Regel deaktivieren/reaktivieren
- Regel löschen

Eingabe:

- Ganzzahlige Unter- und Obergrenze; 0 ist erlaubt, negative Werte nicht
- Preis in Euro und Cent; 0,00 € ist erlaubt, negative Preise nicht
- Validierung sofort und beim Speichern

Überlappende Regeln innerhalb derselben Kategorie verhindern. Die Fehlermeldung soll die kollidierenden Bereiche nennen. Die Prüfung gilt auch für inaktive Regeln.

### 6.1 Preis- oder Bereichsänderung

Jede Änderung an Preisen oder Wertebereichen berechnet **alle vorhandenen Highlights über alle Spieltage hinweg** neu. Es gibt keine Auswahl „nur zukünftige Highlights ändern“.

Ablauf:

- Auswirkungen analysieren (betroffene Regeln, alter/neuer Bereich bzw. Preis, Anzahl betroffener Highlights, betroffene Spieltage, finanzielle Auswirkung, soweit berechenbar)
- bei keinen betroffenen Highlights direkt speichern
- bei betroffenen Highlights Popup mit den Auswirkungen und ausdrücklicher Bestätigung
- nach Bestätigung automatische Neuberechnung aller Highlights
- kann ein Highlight anschließend keiner gültigen Regel mehr zugeordnet werden, wird es als **„keine gültige Preisregel“** markiert (siehe 6.3)

Es gibt keinen Zustand „abgeschlossener Spieltag“, der eine Ausnahme rechtfertigt. Vergangene Spieltage werden genauso neu berechnet wie aktuelle.

### 6.2 Regel deaktivieren/reaktivieren

- Eine deaktivierte Regel gilt nicht für neue Highlights.
- Bereits vorhandene Highlights, die einer inaktiven Regel zugeordnet sind, behalten diese Zuordnung und ihren Preis und dürfen weiterhin bearbeitet werden, sofern die Bearbeitung fachlich sinnvoll möglich ist.
- Eine deaktivierte Regel kann reaktiviert werden, sofern keine Überschneidung entsteht.
- Das Reaktivieren kann dazu führen, dass bisher unzugeordnete Highlights bei der nächsten Neuberechnung wieder zugeordnet werden.

### 6.3 Regel löschen

Beim Löschen einer Regel mit betroffenen Highlights erscheint ein Popup mit genau zwei Auswahlmöglichkeiten:

1. **Zugehörige Highlights ebenfalls löschen.**
2. **Zugehörige Highlights behalten.**

Als zugehörig gelten alle Highlights, deren Kategorie und konkreter Wert aktuell in den Wertebereich der Regel fallen, unabhängig davon, ob sie bereits als unzugeordnet markiert sind.

Das Popup zeigt vor der Entscheidung Anzahl und Spieltage der betroffenen Highlights sowie die voraussichtlichen Auswirkungen.

- Bei „ebenfalls löschen“ werden die betroffenen Highlights und ihre Werferzuordnungen endgültig gelöscht.
- Bei „behalten“ wird die Regel gelöscht; die Highlights bleiben erhalten und werden neu ausgewertet. Sie werden einer anderen aktiven Regel zugeordnet oder als „keine gültige Preisregel“ markiert.

### 6.4 Anzeige „keine gültige Preisregel“

Ein Highlight ohne gültige Preisregel wird in allen Listen und in der Ereignisliste deutlich markiert:

- Kennzeichnung „keine gültige Preisregel“
- kein Preis, kein Beitrag
- Hinweis, dass die betroffenen Summen unvollständig sind
- Sprungmöglichkeit zur Regelpflege, um eine passende Regel anzulegen oder zu reaktivieren

## 7. Spieltage – Liste

Übersicht aller Spieltage:

- Nummer/Reihenfolge
- Name (Pflicht)
- Datum (optional)
- Gegner (optional)
- Heim/Auswärts (optional)
- Uhrzeit (optional)
- Gesamtbetrag der Mannschaft
- Anzahl Highlights
- ggf. Kennzeichnung unvollständiger Summen

Es gibt **keinen Status** und keine Aktion „abschließen“/„wieder öffnen“.

Aktionen:

- Spieltag erstellen
- Spieltag öffnen
- Spieltag bearbeiten
- Spieltag endgültig löschen

Beim Erstellen ist nur der Name verpflichtend. Alle anderen Felder sind optional. Mehrere Spieltage dürfen denselben Namen haben.

Die Reihenfolge wird automatisch fortlaufend vergeben und kann nachträglich geändert werden. Sie hat keinen Einfluss auf Berechnungen.

Löschen:

- jederzeit möglich
- bei vorhandenen Highlights oder anderen Daten deutliche Warnung mit zusätzlicher Bestätigung
- nach Bestätigung werden der Spieltag und alle zugehörigen Daten endgültig gelöscht
- kein Archiv, keine Wiederherstellung

## 8. Spieltagsdetailansicht

### 8.1 Kopfbereich

Oben:

- Spieltagsnummer/Reihenfolge
- Spieltagsname
- Datum, Gegner, Heim/Auswärts, Uhrzeit, falls vorhanden
- kompakte Abrechnung aller beitragspflichtigen Mitglieder:
  - Soll
  - eigene Highlights
- Gesamtbetrag des Spieltags
- Gesamtzahl Highlights
- ggf. Kennzeichnung unvollständiger Summen

Es gibt keine Statusanzeige und keine Anzeige von „bezahlt“, „offen“ oder „Guthaben“.

### 8.2 Mitglieder-Highlight-Raster

Das Raster orientiert sich an der Excel-Datei und dient als schnelle Übersicht:

- Zeilen: alle aktuell verwendeten Preisregeln/Highlight-Typen
- Spalten: alle Mitglieder des Spieltags-Snapshots, die im Raster erscheinen
- Zellen: Anzahl der entsprechenden Highlights des jeweiligen Mitglieds

Archivierte Mitglieder erscheinen **nicht** im Mitglieder-Raster. Sie können dennoch als beitragspflichtig in der Abrechnungsliste eines bestehenden Spieltags geführt werden (bei Austrittsoption A sowie bei Austrittsoption B für Spieltage bis zum Ausscheiden).

Das Raster ist eine **abgeleitete Übersicht** aus den einzelnen Highlight-Ereignissen. Es ist nicht selbst die primäre Eingabe von Anzahlen. Leere Zellen bedeuten 0.

Klick auf eine Zelle:

- filtert die Ereignisliste auf das betreffende Mitglied und die betreffende Preisregel
- zeigt die einzelnen Ereignisse mit ihren konkreten Werten

Das Raster reagiert dynamisch auf die Mitglieder und Preisregeln des Spieltags. Es darf keine fest codierte Anzahl von Mitgliedern oder Highlight-Zeilen geben.

### 8.3 Beitragspflicht im Spieltag

Die Abrechnungsliste des Spieltags zeigt alle beitragspflichtigen Mitglieder, einschließlich archivierter Mitglieder mit Austrittsoption A sowie archivierter Mitglieder mit Austrittsoption B, die zu diesem Spieltag gehören und deren Ausscheiden nach dem Anlegen dieses Spieltags liegt.

Für die Beitragspflicht ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich. Es gibt kein Kennzeichen „mindestens ein Spiel bestritten“.

### 8.4 Ereignisliste und Werteingabe

Unterhalb oder neben dem Raster befindet sich die Ereignisliste des Spieltags. Sie ist die primäre Erfassungs- und Bearbeitungsoberfläche.

Spalten:

- Mitglied/Werfer
- Kategorie
- Preisregel bzw. „keine gültige Preisregel“
- konkreter Wert
- bei Doppel-Shortleg: zweiter Werfer
- Aktionen: Bearbeiten, Löschen

Aktionen:

- **Highlight hinzufügen:** öffnet einen Dialog mit Kategorie, Preisregel, konkretem Wert und Werfer
- **Highlight bearbeiten:** ändert Wert, Werfer oder Regel; die Berechnung wird sofort aktualisiert
- **Highlight löschen:** mit Bestätigung; die Berechnung wird sofort aktualisiert

Validierung:

- Wert ist Pflicht und muss eine nicht-negative ganze Zahl sein
- Wert muss genau einer Preisregel der Kategorie entsprechen
- Werfer ist Pflicht
- Bei Highscore/Highfinish und Einzel-Shortleg: genau ein Werfer
- Bei Doppel-Shortleg: genau zwei unterschiedliche Werfer
- Doppel-Shortleg ist nur bei Shortleg erlaubt

**Werferauswahl:**

- Es können ausschließlich angelegte, nicht archivierte Mitglieder ausgewählt werden.
- Mitglieder, die erst nach dem Anlegen des Spieltags angelegt wurden, dürfen ebenfalls ausgewählt werden.
- Der Name des Werfers wird zum Zeitpunkt der Auswahl am Highlight gespeichert. Spätere Namensänderungen verändern diese historische Anzeige nicht.

**Wertänderung und Neuberechnung:**

- Bei einer Änderung des konkreten Werts wird die Preiszuordnung neu ermittelt.
- Fällt der neue Wert weiterhin in den Bereich der ursprünglich zugeordneten Regel, bleibt diese Regel maßgeblich, auch wenn sie inaktiv ist.
- Andernfalls wird eine aktive Regel gesucht; gibt es keine, wird das Highlight als „keine gültige Preisregel“ markiert.
- Die Oberfläche zeigt die Auswirkung vor dem Speichern an und wendet keinen stillschweigenden Ersatzpreis an.

Wenn kein passender Wert eingegeben wird oder keine Regel passt, wird nicht stillschweigend gespeichert.

### 8.5 Doppel-Shortleg-Bereich

Unterhalb des Einzel-Rasters erscheint ein eigener Bereich für Doppel-Shortlegs:

- pro Ereignis: Shortleg-Preisregel, konkreter Wert (Dartanzahl), genau zwei unterschiedliche Werfer
- mehrere Doppel-Shortlegs derselben Regel müssen erfassbar sein
- jedes Doppel-Shortleg ist genau ein Ereignis
- die Oberfläche muss klar vermeiden, dass ein Doppel-Shortleg versehentlich als zwei Einzel-Shortlegs gezählt wird

**Abrechnungsoption:**

- unterhalb des Mitglieder-Highlight-Rasters befindet sich die Einstellung für Doppel-Shortlegs mit genau zwei Möglichkeiten:
  - **Option A:** beide Werfer sind vollständig beitragsfrei
  - **Option B:** beide Werfer zahlen jeweils die Hälfte ihres normalen Beitrags
- die gewählte Einstellung wird automatisch als Voreinstellung für alle künftig angelegten Spieltage übernommen
- wird die Einstellung eines Spieltags geändert, gilt sie zugleich als neue Voreinstellung für danach angelegte Spieltage
- die Einstellung gilt für alle Doppel-Shortlegs des jeweiligen Spieltags; einzelne Doppel-Shortlegs können nicht abweichen
- bei Option B wird jeder halbe Betrag einzeln auf den nächsten vollen Cent aufgerundet; die Aufteilung wird transparent angezeigt
- wird die Einstellung eines Spieltags geändert, werden alle bereits erfassten Doppel-Shortlegs dieses Spieltags neu berechnet; die Auswirkung wird vor dem Speichern angezeigt

### 8.6 Abrechnung unter dem Raster

Unterhalb der Highlight-Erfassung:

- Sollbetrag je Mitglied
- Gesamtbetrag des Spieltags
- Gesamtzahl Highlights
- bei Doppel-Shortlegs: Anzahl als ein Ereignis, persönliche Zählung für beide Werfer
- ggf. Kennzeichnung unvollständiger Summen

Die Zahlen aktualisieren sich unmittelbar nach jeder Änderung.

## 9. PDF-Export

Folgende Auswertungen müssen als PDF exportiert werden können:

1. **Gesamtabrechnung der Saison**
   - Mannschaftsname
   - Saisonbezeichnung
   - Mitgliederabrechnung mit Soll gesamt und Anzahl eigener Highlights
   - Spieltagsübersicht
   - Highlightsummen
   - Gesamtbetrag
   - Erstellungsdatum
   - Hinweis, falls Summen wegen unzugeordneter Highlights unvollständig sind

2. **Abrechnung einzelner Spieltage**
   - Spieltagsdaten
   - Mitgliederabrechnung mit Soll
   - Highlight-Liste
   - Gesamtbetrag
   - Erstellungsdatum
   - Hinweis auf unzugeordnete Highlights

3. **Mitgliederstatistiken**
   - Mitglieder mit Soll gesamt und Anzahl eigener Highlights
   - Aufschlüsselung nach Kategorie/Regel
   - Doppel-Shortlegs: in der Gesamtstatistik ein Ereignis, in der persönlichen Statistik für beide Werfer je ein Ereignis

4. **Saisonübersicht mit allen Highlights**
   - alle Spieltage
   - alle Highlight-Ereignisse mit Werfer(n), Wert, Regel und Preis
   - Highlights ohne gültige Preisregel werden als solche ausgewiesen
   - Gesamtsummen

PDFs müssen lesbar und druckbar sein. Beträge in deutscher Darstellung (z. B. `12,30 €`), Datumsangaben im Format `05.12.2026`.

## 10. Fehlermeldungen und Bestätigungen

Fehler verständlich und handlungsorientiert anzeigen:

- Preisbereiche überschneiden sich
- keine Preisregel passt zum Highlightwert
- Werfer fehlt
- Doppel-Shortleg benötigt genau zwei unterschiedliche Werfer
- Doppel-Shortleg ist nur bei Shortleg erlaubt
- ungültiger Wert (negativ oder nicht ganzzahlig)
- ungültiger Preis (negativ)
- Datei kann nicht geöffnet werden
- Speichern fehlgeschlagen (Autosave)
- Regel kann nur nach Entscheidung über die betroffenen Highlights gelöscht werden
- Spieltag enthält Daten und kann nur nach zusätzlicher Bestätigung gelöscht werden
- Mitglied kann nur nach Auswahl der Austrittsoption A oder B archiviert werden

Bestätigungen mit Auswirkungsanzeige:

- Preis- oder Bereichsänderung mit betroffenen Highlights
- Preisregel-Löschung mit betroffenen Highlights
- Löschen eines Spieltags mit Daten
- Löschen eines Highlights
- Archivieren eines Mitglieds mit Auswirkungen
- Änderung der Doppel-Shortleg-Option auf einem Spieltag mit bestehenden Doppel-Shortlegs

## 11. Automatisches Speichern und Status

- Alle Änderungen werden automatisch und unmittelbar gespeichert.
- Es gibt keinen manuellen Speichern-Button.
- Die Datenbank speichert Änderungen transaktional. Massen-Neuberechnungen nach Preisänderungen erfolgen in einer Transaktion.
- Ein sichtbarer Status zeigt „Gespeichert“, „Speichert …“ oder „Speichern fehlgeschlagen“.
- Bei einem Speicherfehler müssen die betroffenen Eingaben sichtbar als nicht gespeichert gekennzeichnet werden; die Anwendung darf keinen Erfolg vortäuschen.
- Beim Profilwechsel oder Schließen darf es keine ungesicherten Änderungen geben, die stillschweigend verloren gehen.

## 12. Formate und Bedienung

- Oberfläche vollständig auf Deutsch.
- Währung ausschließlich Euro (€).
- Deutsche Zahlen- und Datumsformate, z. B. `1.234,56 €` und `05.12.2026`.
- Sinnvolle Fokusreihenfolge und Tastaturbedienung.
- Direkte Validierung.
- Klare Lade-/Speicherzustände.
- Keine abgeschnittenen Tabellen bei vielen Mitgliedern/Regeln; horizontales Scrollen oder geeignete Layouts.
- Leere Zustände mit verständlichen Hinweisen.
