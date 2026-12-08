# UI_DESIGN – Oberfläche und Bedienabläufe

## 1. Designziel

Die Anwendung soll wie ein modernes, zurückhaltendes Desktop-Verwaltungsprogramm wirken:

- klare Hierarchie,
- gut lesbare Tabellen,
- dezente, neutrale Farben,
- flache Flächen statt überladener Dashboard-Karten,
- schnelle Dateneingabe,
- sichtbare Geldbeträge und Zustandsinformationen,
- gute Bedienbarkeit mit Maus und Tastatur.

Keine reine Excel-Kopie, aber die vertraute tabellarische Erfassung soll erhalten bleiben.

**Grundsatz:** Es gibt keine Zahlungsverwaltung. Die Oberfläche zeigt ausschließlich Beitrags-/Sollbeträge. Es gibt keine Eingabefelder für tatsächliche Zahlungen, Teilzahlungen, offene Forderungen oder Guthaben.

**Grundsatz zur Preisberechnung:** Es gibt keine dauerhaft festgeschriebenen alten Preise. Preise werden aus den aktuell gültigen Preisregeln abgeleitet. Jede Änderung an Preisen oder Wertebereichen stößt eine vollständige Neuberechnung an; bei betroffenen Highlights kann der Benutzer den bisherigen Preis vorübergehend beibehalten (siehe Abschnitt 6).

**Designleitlinie:** Neutrale Flächen und Rahmen, Teal nur als Akzent für primäre Aktionen, Fokus und ausgewählte Navigation. Statusfarben werden nur dort eingesetzt, wo sie eine konkrete Bedeutung tragen. Rundungen sind reduziert (`6px`/`4px`), Karten und Panels sind flach und durch Trennlinien gegliedert. Der Modaldialog behält einen weichen Schatten.

## 2. Startansicht / Profilverwaltung

Beim Start:

- Schaltfläche „Neue Mannschaft erstellen“
- Schaltfläche „Bestehende Mannschaft öffnen“
- Liste zuletzt verwendeter Profile, sofern lokal verfügbar
- Theme-Umschalter für Light/Dark Mode

Neue Mannschaft:

- Mannschafts-/Profilname (Pflicht)
- Speicherort und Dateiname auswählen
- optional Saisonbezeichnung
- anschließend leeres Profil öffnen

Bestehende Mannschaft:

- `.hkc`-Datei auswählen
- Datei prüfen und bei Schema-Version 1 mit Sicherungskopie auf Version 2 migrieren
- Profil öffnen
- bei inkompatibler oder beschädigter Datei verständliche Meldung anzeigen

Innerhalb eines geöffneten Profils muss „Mannschaft wechseln“ bzw. „Profil schließen“ erreichbar sein. Es ist immer nur eine Saison gleichzeitig geöffnet. Beim Öffnen einer anderen Datei wird die aktuelle Datei geschlossen; Daten dürfen nicht vermischt werden.

Die Startansicht trägt den Untertitel „Premium App“.

## 3. Hauptlayout

Linke Seitenleiste mit vier Hauptreitern:

1. Gesamtübersicht
2. Mitglieder
3. Preisliste
4. Spieltage

Profilname und Saisonbezeichnung sind dauerhaft sichtbar. In der oberen Leiste stehen der Theme-Umschalter und der Speicherstatus bereit. Optional am unteren Rand:

- Profil wechseln
- Export/Backup
- Einstellungen/Info

Ein Speicherstatus zeigt an, ob die letzte Änderung erfolgreich gespeichert wurde (z. B. „Gespeichert“, „Speichert …“, „Speichern fehlgeschlagen“). Es gibt keinen manuellen Speichern-Button.

### 3.1 Light- und Dark-Theme

- Es gibt genau zwei Themes: **Light** und **Dark**. Light ist der Standard.
- Der Umschalter ist in der Startansicht und in der oberen Leiste der AppShell erreichbar und wechselt direkt, ohne zusätzlichen Dialog.
- Die Auswahl wird unter `highlightkasse.theme.v1` im lokalen Speicher abgelegt und beim nächsten Start vor dem ersten Rendern wiederhergestellt.
- `data-theme` und `color-scheme` am Dokumentwurzelelement steuern auch native Eingabeelemente, Dropdowns und Bildlaufleisten.
- Alle Seiten, Formulare, Tabellen, Dialoge, Filter, Badges und Statusanzeigen verwenden denselben zentralen CSS-Token-Satz.
- Das Theme ist eine lokale Bedienereinstellung und nicht Teil der `.hkc`-Datei.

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
- Mitglied archivieren (Austrittsoption A oder B)
- Mitglied reaktivieren
- Mitglied endgültig löschen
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

### 5.1 Endgültiges Löschen eines Mitglieds

Die Aktion „Löschen“ ist von „Archivieren“ getrennt und für aktive wie archivierte Mitglieder verfügbar. Vor dem Löschen öffnet sich ein Dialog mit genau zwei Varianten:

1. **Mitglied und alle Highlights löschen** (`delete-highlights`)
2. **Mitglied löschen, Highlights behalten** (`keep-highlights`)

Der Dialog:

- lässt die Bestätigung erst zu, wenn eine Variante gewählt wurde,
- zeigt die Anzahl betroffener Highlights,
- nennt die betroffenen Spieltage,
- nennt die Anzahl betroffener Doppel-Shortlegs,
- zeigt die Kasse gesamt vor/nach inklusive Delta,
- zeigt das Soll des Mitglieds vor/nach,
- zeigt die Anzahl verbleibender Mitglieder,
- erklärt bei „Highlights behalten“, wie viele Highlights mit historischem Werfernamen erhalten bleiben und wie viele Werferzuordnungen vom Mitglied gelöst werden.

Nach erfolgreicher Löschung verschwindet das Mitglied aus der Liste. Schlägt das Speichern fehl, bleibt der Dialog geöffnet, zeigt den Fehler und das Mitglied bleibt erhalten.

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

### 6.1 Preis-, Bereichs-, Kategorie- oder Statusänderung

Jede Änderung stößt eine Prüfung an, welche vorhandenen Highlights über alle Spieltage hinweg tatsächlich betroffen sind. Es gibt keine Auswahl „nur zukünftige Highlights ändern“.

Ablauf:

- Auswirkungen analysieren (betroffene Regeln, alter/neuer Bereich/Preis/Kategorie/Status, Anzahl betroffener Highlights, betroffene Spieltage, Preisentwicklung, finanzielle Auswirkung, soweit berechenbar)
- bei keinen betroffenen Highlights direkt speichern; es erscheint kein Bestätigungsdialog
- bei betroffenen Highlights Dialog mit zwei Strategien:
  - **„Alle Highlights aktualisieren“ (`recalculate`)** – vollständige Neuberechnung, beendet eine frühere Beibehaltung
  - **„Bisherige Preise beibehalten“ (`retain`)** – hält für die betroffenen, noch nicht beibehaltenen Highlights den bisherigen Preis fest
- die Auswahl aktualisiert die Vorschau unmittelbar; angezeigte Summen passen immer zur gewählten Strategie
- nach Bestätigung wird die Änderung transaktional gespeichert
- kann ein Highlight anschließend keiner gültigen Regel mehr zugeordnet werden und wird nicht beibehalten, wird es als **„keine gültige Preisregel“** markiert (siehe 6.3)

Es gibt keinen Zustand „abgeschlossener Spieltag“, der eine Ausnahme rechtfertigt. Vergangene Spieltage werden genauso behandelt wie aktuelle.

### 6.2 Regel deaktivieren/reaktivieren

- Eine deaktivierte Regel gilt nicht für neue Highlights.
- Bereits vorhandene Highlights, die einer inaktiven Regel zugeordnet sind, behalten diese Zuordnung und ihren Preis und dürfen weiterhin bearbeitet werden, sofern die Bearbeitung fachlich sinnvoll möglich ist.
- Eine deaktivierte Regel kann reaktiviert werden, sofern keine Überschneidung entsteht.
- Das Reaktivieren kann dazu führen, dass bisher ungeordnete Highlights wieder zugeordnet werden. Eine bestehende Preis-Beibehaltung wird nicht überschrieben.
- Sind durch eine Statusänderung ausnahmsweise Highlights tatsächlich betroffen, erscheint derselbe Strategiedialog wie bei Preisänderungen.

### 6.3 Regel löschen

Beim Löschen einer Regel erscheint ein Dialog mit drei ausdrücklich benannten Varianten:

1. **Highlights löschen** (`delete-highlights`)
2. **Highlights neu bewerten** (`keep-highlights`)
3. **Bisherige Preise beibehalten** (`keep-prices`)

Als betroffen gelten alle Highlights, deren Kategorie und konkreter Wert aktuell in den Wertebereich der Regel fallen, unabhängig davon, ob sie bereits als unzugeordnet markiert sind.

Der Dialog zeigt vor der Entscheidung Anzahl und Spieltage der betroffenen Highlights sowie die voraussichtlichen Auswirkungen.

- Bei „Highlights löschen“ werden die betroffenen Highlights und ihre Werferzuordnungen endgültig gelöscht; nicht betroffene Highlights bleiben unverändert.
- Bei „Highlights neu bewerten“ wird die Regel gelöscht; die betroffenen Highlights bleiben erhalten und werden gegen die verbleibenden Regeln neu ausgewertet. Eine frühere Beibehaltung wird beendet.
- Bei „Bisherige Preise beibehalten“ wird die Regel gelöscht; die betroffenen Highlights behalten ihre bisherige Preiszuordnung und ihren bisherigen Preis als Momentaufnahme.
- Die drei Varianten werden auch ohne betroffene Highlights angeboten; ein Hinweis erklärt dann, dass die Auswahl keine Auswirkung hat.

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

Die Detailansicht ist in dieser Reihenfolge gegliedert:

1. Spieltag-Kopfdaten und Kennzahlen
2. Erfasste Highlights einschließlich „Highlight hinzufügen“
3. Mitglieder-Highlight-Raster
4. Doppel-Shortlegs
5. Beitragspflicht je Mitglied
6. Doppel-Shortleg-Abrechnung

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

Unterhalb des Kopfbereichs befindet sich die Ereignisliste des Spieltags. Sie ist die primäre Erfassungs- und Bearbeitungsoberfläche.

Spalten:

- Mitglied/Werfer
- Kategorie
- Preisregel bzw. „keine gültige Preisregel“
- konkreter Wert
- bei Doppel-Shortleg: zweiter Werfer
- Aktionen: Bearbeiten, Löschen

Aktionen:

- **Highlight hinzufügen:** öffnet einen Dialog mit Kategorie, Preisregel, konkretem Wert und Werfer. Doppel-Shortlegs werden ausschließlich hierüber mit der Art „Doppel-Shortleg“ erfasst.
- **Highlight bearbeiten:** ändert Wert, Werfer oder Regel; die Berechnung wird sofort aktualisiert
- **Highlight löschen:** mit Bestätigung; die Berechnung wird sofort aktualisiert

Validierung:

- Wert ist Pflicht und muss eine nicht-negative ganze Zahl sein
- Wert muss genau einer Preisregel der Kategorie entsprechen, sofern kein beibehaltener Preis vorliegt
- Werfer ist Pflicht
- Bei Highscore/Highfinish und Einzel-Shortleg: genau ein Werfer
- Bei Doppel-Shortleg: genau zwei unterschiedliche Werfer
- Doppel-Shortleg ist nur bei Shortleg erlaubt

**Werferauswahl:**

- Es können ausschließlich angelegte, nicht archivierte und nicht gelöschte Mitglieder ausgewählt werden.
- Mitglieder, die erst nach dem Anlegen des Spieltags angelegt wurden, dürfen ebenfalls ausgewählt werden.
- Der Name des Werfers wird zum Zeitpunkt der Auswahl am Highlight gespeichert. Spätere Namensänderungen verändern diese historische Anzeige nicht.

**Historische Werfer:**

- Wurde ein Mitglied endgültig gelöscht und seine Highlights behalten, zeigt die Ereignisliste weiterhin den historischen Namen und kennzeichnet ihn mit „historische Werfer (Mitglied gelöscht)“.
- In der Doppel-Shortleg-Tabelle wird jede Werferposition einzeln gekennzeichnet, sodass Doppel-Shortlegs mit einem oder zwei gelöschten Werfern korrekt dargestellt werden.
- Im Bearbeitungsdialog eines historischen Highlights werden die Werfer als nicht auswählbare historische Angaben angezeigt. Der Highlight-Wert bleibt bearbeitbar; die Werfer können nicht erneut als aktive Mitglieder gewählt werden.
- Im Erfassungsdialog erscheinen gelöschte Mitglieder nicht als Werferoption.

**Beibehaltener Preis:**

- Ein Highlight mit beibehaltetem Preis wird dezent mit dem Badge „beibehalten“ markiert.
- Ein Tooltip erklärt die Herkunft aus einer früheren Regelzuordnung und die Möglichkeit einer späteren vollständigen Neuberechnung.
- Der Preis bleibt auch sichtbar, wenn die ursprüngliche Regel inzwischen gelöscht wurde.

**Wertänderung und Neuberechnung:**

- Bei einer Änderung des konkreten Werts wird die Preiszuordnung neu ermittelt; eine bestehende Preis-Beibehaltung wird beendet.
- Fällt der neue Wert weiterhin in den Bereich der ursprünglich zugeordneten Regel, bleibt diese Regel maßgeblich, auch wenn sie inaktiv ist.
- Andernfalls wird eine aktive Regel gesucht; gibt es keine, wird das Highlight als „keine gültige Preisregel“ markiert.
- Die Oberfläche zeigt die Auswirkung vor dem Speichern an und wendet keinen stillschweigenden Ersatzpreis an.

Wenn kein passender Wert eingegeben wird oder keine Regel passt, wird nicht stillschweigend gespeichert.

### 8.5 Doppel-Shortleg-Bereich

Der Bereich für Doppel-Shortlegs zeigt die erfassten Ereignisse:

- pro Ereignis: Shortleg-Preisregel bzw. beibehaltener Preis, konkreter Wert (Dartanzahl), genau zwei unterschiedliche Werfer
- mehrere Doppel-Shortlegs derselben Regel sind erfassbar
- jedes Doppel-Shortleg ist genau ein Ereignis
- die Oberfläche vermeidet klar, dass ein Doppel-Shortleg versehentlich als zwei Einzel-Shortlegs gezählt wird
- es gibt keine separate Schaltfläche „Doppel-Shortleg hinzufügen“; ein Hinweis verweist auf „Highlight hinzufügen“ mit der Art „Doppel-Shortleg“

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
   - Hinweis, falls Summen wegen ungeordneter Highlights unvollständig sind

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
   - beibehaltene Preise werden als solche ausgewiesen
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
- Mitglied kann nur nach Auswahl einer Löschstrategie endgültig gelöscht werden

Bestätigungen mit Auswirkungsanzeige:

- Preis-, Bereichs-, Kategorie- oder Statusänderung mit betroffenen Highlights
- Preisregel-Löschung mit betroffenen Highlights
- Löschen eines Spieltags mit Daten
- Löschen eines Highlights
- Archivieren eines Mitglieds mit Auswirkungen
- Endgültiges Löschen eines Mitglieds mit einer der beiden Strategien
- Änderung der Doppel-Shortleg-Option auf einem Spieltag mit bestehenden Doppel-Shortlegs

## 11. Automatisches Speichern und Status

- Alle Änderungen werden automatisch und unmittelbar gespeichert.
- Es gibt keinen manuellen Speichern-Button.
- Die Datenbank speichert Änderungen transaktional. Massen-Neuberechnungen nach Preisänderungen und Mitgliederlöschungen erfolgen in einer Transaktion.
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
- Die obere Leiste bricht auf schmalen Ansichten um, sodass Theme-Umschalter und Speicherstatus nicht abgeschnitten werden.
- Tabellenaktionen stehen in einem kompakten Raster; Löschen-Schaltflächen sind rot umrandet statt flächig gefüllt.
