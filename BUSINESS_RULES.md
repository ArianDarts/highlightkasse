# BUSINESS_RULES – Verbindliche fachliche Regeln

Dieses Dokument definiert die fachliche Wahrheit der Anwendung. Die Berechnungslogik muss zentral implementiert und unabhängig von der Oberfläche testbar sein.

**Grundsatz:** Es gibt keine Zahlungsverwaltung. Die Anwendung berechnet ausschließlich Beitrags-/Sollbeträge. Es werden keine tatsächlichen Zahlungen, Teilzahlungen, offenen Forderungen, Stornierungen oder Guthaben erfasst.

## 1. Mannschaftsprofil und Saison

1. Eine `.hkc`-Datei entspricht genau einer Saison.
2. Alle Spieltage innerhalb einer Datei gehören zu dieser Saison.
3. Jede Saison besitzt ihre eigenen Mitglieder, Preisregeln, Spieltage, Highlights und Auswertungen.
4. Es können mehrere unabhängige `.hkc`-Dateien angelegt und geöffnet werden. Es ist immer nur eine Saison gleichzeitig geöffnet.
5. Ein Mannschaftsprofil besitzt einen Profilnamen (Pflicht) und optional eine Saisonbezeichnung.
6. Jeder Datensatz gehört genau zu dem Profil, in dessen Datei er gespeichert ist.
7. Die Datei ist portabel und eigenständig. Beim Öffnen werden Schema-Version und Integrität geprüft. Beschädigte oder inkompatible Dateien dürfen nicht stillschweigend überschrieben werden.
8. Dateien der Schema-Version 1 werden beim Öffnen verlustfrei auf Schema-Version 2 migriert. Vor der Migration wird eine Sicherungskopie angelegt.

## 2. Mitglieder und Beitragspflicht

### 2.1 Grundlagen

1. Ein Profil besitzt eine beliebige Anzahl von Mitgliedern.
2. Jedes Mitglied hat eine eindeutige interne ID. Der Name muss nicht eindeutig sein; mehrere Mitglieder dürfen denselben Namen haben.
3. Ein Mitglied ist für einen Spieltag beitragspflichtig, wenn es im Beitragspflichten-Snapshot dieses Spieltags als beitragspflichtig geführt wird.
4. **Es gibt keine allgemeine Anwesenheitskontrolle.** Anwesenheit oder Abwesenheit beim Ligaspiel ändert die Beitragspflicht nicht.
5. Für die Austrittsoption B (siehe 2.3) ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich. Die Beitragspflicht ergibt sich ausschließlich aus dem Zeitpunkt der Archivierung und der Zugehörigkeit des Mitglieds zum jeweiligen Spieltag.
6. Ein Mitglied zahlt für ein eigenes Einzel-Highlight nicht; es zahlt für alle anderen Highlights nach den normalen Regeln.
7. Ein Mitglied kann mehrere Highlights werfen. Die Befreiung wird für jedes Ereignis separat angewendet.
8. Ein Mitglied muss nicht zwingend beitragspflichtig sein, um als Werfer ausgewählt zu werden. Beitragspflicht und Werferberechtigung sind voneinander unabhängig.
9. Als Werfer können ausschließlich angelegte, nicht archivierte und nicht gelöschte Mitglieder ausgewählt werden. Gäste können keine Highlights werfen.
10. Mitglieder, die erst nach dem Anlegen eines Spieltags angelegt werden, dürfen bei diesem Spieltag als Werfer ausgewählt werden. Sie müssen nicht im Mitglieder-Raster des Spieltags enthalten sein.

### 2.2 Mitglieder-Snapshots pro Spieltag

1. Beim Anlegen eines Spieltags wird für die zu diesem Zeitpunkt geführten Mitglieder ein Beitragspflichten-Snapshot angelegt.
2. Jeder Snapshot-Eintrag speichert den damaligen Namen (`display_name_snapshot`) und die Beitragspflicht (`is_liable`).
3. Aktive Mitglieder werden mit `is_liable = 1` übernommen.
4. Archivierte Mitglieder mit Austrittsoption A werden mit `is_liable = 1` übernommen, auch wenn sie nicht im Mitglieder-Raster erscheinen.
5. Archivierte Mitglieder mit Austrittsoption B werden in neu angelegten Spieltagen nicht mehr übernommen. Ihre Beitragspflicht für bereits angelegte Spieltage bleibt nach den Regeln in 2.3 erhalten.
6. **Neu angelegte Mitglieder werden nicht automatisch in bereits angelegte Spieltage aufgenommen.** Sie können dort aber als Werfer ausgewählt werden.
7. Eine spätere Namensänderung eines Mitglieds darf historische Anzeigen bereits angelegter Spieltage nicht rückwirkend verändern. Neue Spieltage verwenden den aktuellen Namen.
8. Für Werfer, die im Beitragspflichten-Snapshot eines Spieltags enthalten sind, gilt der damalige Snapshot-Name auch in Highlight-Anzeigen.
9. Für Werfer, die erst nach dem Anlegen des Spieltags angelegt und ausgewählt werden, wird der Name zum Zeitpunkt der Werferauswahl am Highlight gespeichert.
10. **Ausnahmen von der Unveränderlichkeit:** Die Beitragspflicht eines
    vorhandenen Snapshot-Eintrags kann in der Spieltagsansicht für genau diesen
    Spieltag manuell geändert werden. Dabei bleiben `display_name_snapshot`,
    `created_at` und alle übrigen Spieltage unverändert; es werden keine
    Snapshot-Einträge angelegt oder gelöscht. Zusätzlich verändert die
    Archivierung eines Mitglieds mit Austrittsoption A die Beitragspflicht in
    bereits angelegten Spieltagen nach den Regeln in 2.3. Bei Austrittsoption B
    bleiben bereits angelegte Spieltage unverändert; das Mitglied wird nur in
    künftig angelegten Spieltagen nicht mehr berücksichtigt.
11. Wird ein Mitglied endgültig gelöscht, werden seine Snapshot-Einträge entfernt; seine Highlights können mit historischem Werfernamen erhalten bleiben (siehe 2.6).
12. Die Spieltagsansicht zeigt alle vorhandenen Snapshot-Einträge des
    Spieltags, einschließlich archivierter Mitglieder mit Austrittsoption A.
    Ein nicht beitragspflichtiges Mitglied bleibt als Werfer wählbar.

### 2.3 Mitglied archivieren / Austritt

1. Beim **Archivieren** wird ein Mitglied nicht physisch aus der Datenbank entfernt. Es wird archiviert und aus der aktiven Mitgliederverwaltung entfernt. Die endgültige Löschung ist davon getrennt (siehe 2.6).
2. Beim Archivieren muss eine Auswahl erscheinen:
   - **Austrittsoption A – Beitrag für alles:** Das Mitglied bleibt für sämtliche bereits angelegten Spieltage beitragspflichtig. Es bleibt auch für alle künftig angelegten Spieltage beitragspflichtig. Es wird aus der aktiven Mitgliederverwaltung entfernt.
   - **Austrittsoption B – Nur gespielte Spieltage:** Das Mitglied bleibt für sämtliche bis zu seinem Ausscheiden angelegten Spieltage beitragspflichtig, sofern es zum jeweiligen Spieltag gehört. Für Spieltage, die nach dem Ausscheiden angelegt werden, entfällt die Beitragspflicht. Es ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich.
3. Bei Austrittsoption A setzt die Anwendung für alle bereits angelegten Spieltage `is_liable = 1`, auch wenn das Mitglied dort nicht im ursprünglichen Snapshot enthalten war. Für künftig angelegte Spieltage wird das Mitglied mit `is_liable = 1` übernommen.
4. Bei Austrittsoption B bleiben bereits angelegte Spieltage hinsichtlich der Beitragspflicht des Mitglieds unverändert. Für künftig angelegte Spieltage wird das Mitglied nicht mehr als beitragspflichtig übernommen.
5. Die Beitragspflicht bei Austrittsoption B ergibt sich aus dem Zeitpunkt der Archivierung und der Zugehörigkeit des Mitglieds zum jeweiligen Spieltag. Ein Mitglied gehört zu einem Spieltag, wenn es in dessen Mitglieder-Snapshot enthalten ist.
6. Die Entscheidung (Austrittsoption A oder B) und der Zeitpunkt werden am Mitglied gespeichert.
7. Archivierte Mitglieder bleiben für die Historie erhalten.
8. Archivierte Mitglieder erscheinen nicht mehr im Mitglieder-Raster und nicht mehr in der Werferauswahl.
9. Die bisherige Historie bleibt erhalten.

### 2.4 Reaktivierung

1. Archivierte Mitglieder können wieder aktiviert werden.
2. Ihre bisherige Historie bleibt erhalten.
3. Sie erscheinen nur auf neu angelegten Spieltagen wieder automatisch im Mitglieder-Raster und in der Werferauswahl.
4. Bereits angelegte Spieltage bleiben hinsichtlich ihrer Mitglieder und Beitragspflicht unverändert.
5. Die frühere Austrittsoption bleibt als historische Angabe am Mitglied erhalten.

### 2.5 Namen und Historie

1. Mehrere Mitglieder dürfen denselben Namen haben. Die Identifikation erfolgt ausschließlich über die ID.
2. Bereits angelegte Spieltage behalten den damaligen Mitgliedsnamen.
3. Neue Spieltage verwenden den aktuellen Namen.
4. Eine spätere Namensänderung darf historische Anzeigen nicht rückwirkend verändern.
5. Für Werfer, die im Beitragspflichten-Snapshot eines Spieltags enthalten sind, gilt der damalige Snapshot-Name auch in Highlight-Anzeigen.
6. Für Werfer, die erst nach dem Anlegen des Spieltags angelegt und ausgewählt werden, gilt der Name zum Zeitpunkt der Werferauswahl. Spätere Namensänderungen verändern diese historische Anzeige nicht.
7. Wird ein Mitglied endgültig gelöscht und seine Highlights bleiben erhalten, behalten die betroffenen Werfer ihren historischen `display_name_snapshot` und verlieren nur den Mitgliedsbezug (`member_id = NULL`).

### 2.6 Endgültige Mitgliedslöschung

1. Neben der Archivierung kann ein aktives oder archiviertes Mitglied endgültig gelöscht werden.
2. Vor der Löschung muss eine Vorschau die Auswirkungen beider Varianten zeigen: betroffene Highlights, betroffene Spieltage, Anzahl betroffener Doppel-Shortlegs, Kasse vor/nach, Soll des Mitglieds vor/nach und Anzahl verbleibender Mitglieder.
3. Es gibt genau zwei Varianten:
   - **`delete-highlights` – Mitglied und alle Highlights löschen:** Das Mitglied und jedes Highlight, an dem es als Werfer beteiligt ist, werden entfernt. Ein betroffenes Doppel-Shortleg wird als ganzes Ereignis gelöscht, damit keine unvollständigen Ereignisse entstehen.
   - **`keep-highlights` – Mitglied löschen, Highlights behalten:** Das Mitglied wird entfernt, seine Highlights bleiben jedoch vollständig erhalten. Die betroffenen Werfer erhalten `member_id = NULL`; der historische Anzeigename bleibt bestehen.
4. Beide Varianten entfernen die Snapshot-Einträge des Mitglieds und damit seine Beitragspflicht. Die verbleibenden Mitglieder werden aus den verbleibenden Daten neu berechnet.
5. Bei `keep-highlights` bleibt ein Doppel-Shortleg ein Ereignis mit beiden Werferpositionen, auch wenn einer oder beide Werfer gelöscht wurden.
6. Das gelöschte Mitglied ist anschließend nicht mehr in der Mitgliederliste und kann nicht mehr als aktiver Werfer ausgewählt werden.
7. Die Vorschau verwendet dieselbe Kernfunktion wie die spätere Löschung; die tatsächliche Löschung wird transaktional gespeichert. Schlägt das Speichern fehl, bleibt der bisherige Saisonstand unverändert.
8. Highlights ohne Mitgliedsbezug bleiben in Gesamtzahlen, Kategorie-/Regelstatistiken, Spieltagsübersichten und Beitragssummen enthalten. Sie werden keinem Mitglied mehr persönlich zugerechnet.

## 3. Highlight-Kategorien und Preisregeln

### 3.1 Kategorien

Es gibt genau drei Kategorien:

- **Highscore**
- **Highfinish**
- **Shortleg**

Jede Kategorie kann beliebig viele Preisregeln enthalten.

### 3.2 Aufbau einer Preisregel

Eine Preisregel definiert:

- Untergrenze (ganzzahlig),
- Obergrenze (ganzzahlig),
- Preis pro beitragspflichtigem Mitglied in Euro,
- Aktivstatus (aktiv/inaktiv).

Beispiele für mögliche Konfigurationen:

- Highscore: 171–180 = 0,50 €, 180–180 = 0,50 €, 171–174 = 0,40 €
- Highfinish: 100–119 = 0,20 €, 120–129 = 0,30 €, 170–170 = 5,00 €
- Shortleg: 18–20 = 0,40 €, 15–17 = 0,70 €, 9–9 = 10,00 €

Die Beispiele zeigen mögliche Konfigurationen, nicht gleichzeitig gültige überlappende Regeln.

### 3.3 Wertebereiche und Überschneidungen

1. Innerhalb derselben Kategorie dürfen sich keine Wertebereiche überschneiden. Die Prüfung erfolgt inklusive der Grenzen: 171–180 überschneidet sich mit 180–180.
2. Eine neue Regel oder Änderung, die eine Überschneidung erzeugen würde, wird abgelehnt. Die Fehlermeldung nennt die kollidierenden Bereiche.
3. Zwischen unterschiedlichen Kategorien sind gleiche Zahlenbereiche erlaubt.
4. Untergrenze muss kleiner oder gleich Obergrenze sein.
5. Untergrenze und Obergrenze dürfen 0 sein. Negative Werte sind nicht zulässig.
6. Es gibt keine fachlichen Obergrenzen (z. B. 180 bei Highscore oder 9 bei Shortleg). Die Anwendung erzwingt nur die genannten technischen Regeln.
7. Die Überschneidungsprüfung gilt für alle vorhandenen Regeln einer Kategorie, unabhängig davon, ob sie aktiv oder inaktiv sind. Dadurch kann eine inaktive Regel nicht durch Reaktivierung eine Überschneidung erzeugen.

### 3.4 Preise

1. Preise werden in Euro eingegeben und intern exakt als ganzzahlige Centbeträge gespeichert.
2. Negative Preise sind nicht erlaubt.
3. Ein Preis von 0,00 € ist erlaubt. Die Anwendung darf einen entsprechenden Hinweis anzeigen, darf die Regel aber nicht durch technische Validierungen verhindern.
4. Geldbeträge werden ausschließlich in Integer-Cent berechnet; Fließkommazahlen sind für Geldberechnungen nicht zulässig.

### 3.5 Konkrete Werte pro Highlight

1. Jedes Highlight wird mit seinem konkreten Wert erfasst:
   - Highscore und Highfinish mit ihrem jeweiligen Zahlenwert,
   - Shortlegs mit der konkreten Anzahl der benötigten Darts.
2. Der Preis wird anhand der aktuell gültigen Preisregel ermittelt, sofern kein vorübergehend beibehaltener Preis vorliegt.
3. Ein Wert muss genau einer Preisregel seiner Kategorie zugeordnet werden.
4. Wenn keine Regel passt, zeigt die Anwendung einen Fehler und erfindet keinen Preis.
5. Wenn mehrere Regeln passen würden, wählt die Anwendung nicht stillschweigend eine Regel aus, sondern zeigt einen Fehler. Durch die Überschneidungsprüfung sollte dieser Fall nicht auftreten.
6. Die einzelnen Ereignisse müssen nachvollziehbar und separat bearbeitbar sein.

### 3.6 Regeln deaktivieren, reaktivieren und löschen

1. Preisregeln können deaktiviert und wieder aktiviert werden.
2. Deaktivierte Regeln gelten nicht für neue Highlights.
3. Bereits vorhandene Highlights, die einer inaktiven Regel zugeordnet sind, behalten diese Zuordnung und ihren Preis. Sie dürfen weiterhin bearbeitet werden, sofern die Bearbeitung fachlich sinnvoll möglich ist.
4. Preisregeln können endgültig gelöscht werden.
5. Wenn bestehende Highlights von der Löschung betroffen sind, muss vor der Löschung ein Dialog die Auswirkungen erklären und eine Auswahl anbieten:
   - **Highlights löschen (`delete-highlights`):** Die betroffenen Highlights und ihre Werferzuordnungen werden endgültig gelöscht.
   - **Highlights neu bewerten (`keep-highlights`):** Die Regel wird gelöscht; die betroffenen Highlights bleiben erhalten und werden gegen die verbleibenden Regeln neu ausgewertet.
   - **Bisherige Preise beibehalten (`keep-prices`):** Die Regel wird gelöscht; die betroffenen Highlights behalten ihre bisherige Preiszuordnung und ihren bisherigen Preis als vorübergehende Momentaufnahme.
6. Als betroffen gelten alle Highlights, deren Kategorie und konkreter Wert aktuell in den Wertebereich der Regel fallen, die die Regel referenzieren oder deren effektive Zuordnung auf die Regel verweist – unabhängig davon, ob sie bereits als unzugeordnet markiert sind.
7. Bei `keep-highlights` werden nur die betroffenen Highlights neu bewertet; nicht betroffene Highlights bleiben unverändert. Eine frühere Preis-Beibehaltung eines betroffenen Highlights wird dabei beendet.
8. Bei `keep-prices` bleiben nicht betroffene Highlights unverändert. Ein Verweis auf die gelöschte Regel wird am Highlight auf `NULL` gesetzt; die Momentaufnahme bleibt gültig.
9. Die drei Löschvarianten werden auch dann angeboten, wenn keine Highlights betroffen sind; ein Hinweis erklärt dann, dass die Auswahl keine Auswirkung hat.
10. Die bisherigen historischen Werte dürfen nicht unbemerkt verändert werden. Die automatische Neuberechnung nach einer Preis- oder Bereichsänderung ist ausdrücklich gewollt und wird vor dem Speichern transparent angezeigt.

### 3.7 Automatische Neuberechnung aller Highlights

1. **Jede Änderung an Preisen oder Wertebereichen einer Preisregel stößt eine Neuberechnung sämtlicher vorhandener Highlights über alle Spieltage hinweg an.** Bei betroffenen Highlights entscheidet der Benutzer, ob tatsächlich neu berechnet oder der bisherige Preis vorübergehend beibehalten wird.
2. Ohne betroffene Highlights wird direkt gespeichert; es ist keine Beibehaltungsentscheidung erforderlich. Eine bestehende Beibehaltung wird dabei nicht unnötig beendet.
3. Eine vollständige Neuberechnung („Alle Highlights aktualisieren“) entfernt jede vorübergehende Preis-Beibehaltung. Maßgeblich sind dann ausschließlich die aktuell gültigen Preisregeln.
4. Auch vergangene Spieltage werden neu berechnet.
5. Änderungen an Wertebereichen wirken sich ebenfalls auf sämtliche vorhandenen Highlights aus.
6. Die Berechnung erfolgt ausschließlich in ganzzahligen Cent-Beträgen.
7. Für die Neuberechnung gilt:
   - Hat ein Highlight bereits eine zugeordnete Regel und existiert diese Regel noch und enthält ihr Wertebereich den konkreten Wert, bleibt diese Regel maßgeblich – auch wenn sie inaktiv ist.
   - Andernfalls sucht die Anwendung eine aktive Regel derselben Kategorie, deren Wertebereich den konkreten Wert enthält.
   - Gibt es genau eine passende aktive Regel, wird das Highlight dieser Regel zugeordnet.
   - Gibt es keine passende aktive Regel, wird das Highlight als **„keine gültige Preisregel“** markiert.
8. Ein Highlight mit dem Status „keine gültige Preisregel“ hat keinen Preis und erzeugt keinen Beitrag. Es wird in den monetären Summen nicht berücksichtigt. Die betroffenen Summen werden als **unvollständig** gekennzeichnet.
9. Ein Highlight mit dem Status „keine gültige Preisregel“ bleibt als Highlight erhalten, zählt in den Highlight-Anzahlen und kann bearbeitet oder gelöscht werden.
10. Wird später eine passende aktive Regel angelegt oder reaktiviert, wird das Highlight bei der nächsten Zuordnung automatisch wieder zugeordnet. Das Anlegen einer neuen Regel beendet keine bestehende Preis-Beibehaltung.
11. Es gibt keine manuelle Preiszuweisung und keinen manuell eingegebenen Preis für ein Highlight.

### 3.8 Deaktivieren und Reaktivieren im Verhältnis zur Neuberechnung

1. Das Deaktivieren einer Regel verändert die Zuordnung bereits vorhandener Highlights in der Regel nicht. Sie bleiben dieser Regel zugeordnet und behalten ihren Preis.
2. Das Deaktivieren einer Regel verhindert nur, dass neue Highlights dieser Regel zugeordnet werden.
3. Sind durch eine Statusänderung ausnahmsweise Highlights tatsächlich betroffen, wird derselbe Dialog mit „Alle Highlights aktualisieren“ und „Bisherige Preise beibehalten“ angeboten.
4. Das Reaktivieren einer Regel macht sie für neue Highlights wieder verfügbar und kann bisher unzugeordnete Highlights wieder zuordnen. Bestehende Preis-Beibehaltungen werden dabei nicht überschrieben.
5. Wird ein bestehendes Highlight nach einer Deaktivierung bearbeitet, gilt:
   - Fällt der neue Wert weiterhin in den Bereich der ursprünglich zugeordneten Regel, bleibt diese Regel maßgeblich, auch wenn sie inaktiv ist.
   - Fällt der neue Wert nicht mehr in diesen Bereich, sucht die Anwendung eine aktive Regel.
   - Gibt es keine passende aktive Regel, wird das Highlight als „keine gültige Preisregel“ markiert.
6. Eine Wertänderung beendet eine bestehende Preis-Beibehaltung, weil der neue Wert nicht mehr zur bisherigen Momentaufnahme gehört.

### 3.9 Vorübergehende Preis-Beibehaltung

1. Die Preis-Beibehaltung ist eine ausdrücklich gewählte, vorübergehende Momentaufnahme. Sie ist **keine** unveränderliche Preis-Historie.
2. Sie kann bei einer Preisregeländerung (Preis, Bereich, Kategorie oder Status) für die betroffenen Highlights gewählt werden.
3. Beibehalten werden die bisherige Regelzuordnung, der bisherige Preis pro Kopf, die bisherigen Bereichsgrenzen, die Kategorie und der Zeitpunkt.
4. Ein beibehaltenes Highlight verwendet für Abrechnung und Statistik die Momentaufnahme, auch wenn die ursprüngliche Regel geändert oder gelöscht wurde.
5. Eine weitere Regeländerung mit „Bisherige Preise beibehalten“ überschreibt eine bereits vorhandene Beibehaltung nicht.
6. Eine vollständige Neuberechnung entfernt die Beibehaltung. Dazu zählen „Alle Highlights aktualisieren“, „Highlights neu bewerten“ nach einer Regel-Löschung und jede Wertänderung am Highlight.
7. Ein beibehaltener Preis von 0 Cent ist gültig.

## 4. Highlight-Ereignisse

### 4.1 Allgemein

Ein konkretes Highlight ist ein einzelnes Ereignis an einem Spieltag. Es besitzt:

- Kategorie,
- konkreten Wert,
- Zuordnung zu einer Preisregel (nullable),
- einen oder zwei Werfer gemäß Kategorie und Modus,
- Spieltag,
- Zeitstempel der Erfassung bzw. letzten Änderung.

Ein Highlight speichert **regulär keinen festgeschriebenen Preis**. Der Preis wird bei jeder Auswertung aus der aktuell zugeordneten Regel abgeleitet. Ausnahmsweise kann ein Highlight eine vorübergehend beibehaltene Preiszuordnung mitführen (siehe 3.9).

### 4.2 Werfer

1. Als Werfer können ausschließlich angelegte, nicht archivierte und nicht gelöschte Mitglieder ausgewählt werden.
2. Gäste können keine Highlights werfen.
3. Ein Mitglied muss nicht zwingend beitragspflichtig sein, um als Werfer ausgewählt zu werden.
4. Beitragspflicht und Werferberechtigung sind voneinander unabhängig.
5. Archivierte und gelöschte Mitglieder erscheinen nicht in der Werferauswahl.
6. Mitglieder, die erst nach dem Anlegen eines Spieltags angelegt werden, dürfen bei diesem Spieltag als Werfer ausgewählt werden. Ihr Name zum Zeitpunkt der Auswahl wird am Highlight gespeichert.
7. Wird ein Mitglied endgültig gelöscht und seine Highlights bleiben erhalten, bleiben die Werfer mit historischem Namen bestehen, verlieren aber den Mitgliedsbezug. Solche historischen Werfer werden in der Oberfläche entsprechend gekennzeichnet und können nicht erneut als aktive Mitglieder ausgewählt werden.

### 4.3 Einzel-Highlights

1. Highscore und Highfinish werden immer genau einem Mitglied zugeordnet.
2. Einzel-Shortlegs werden genau einem Mitglied zugeordnet.
3. Für ein Einzel-Highlight gilt:
   - Der Werfer zahlt für dieses Highlight 0 €, sofern er beitragspflichtig ist.
   - Jedes andere beitragspflichtige Mitglied zahlt den vollen Preis pro Kopf.
   - Ist der Werfer nicht beitragspflichtig, zahlt er nichts; alle beitragspflichtigen Mitglieder zahlen den vollen Preis.

### 4.4 Doppel-Shortlegs

1. Nur Shortlegs dürfen als Doppel-Highlight erfasst werden.
2. Ein Doppel-Shortleg hat genau zwei unterschiedliche Werfer und ist genau ein Highlight-Ereignis.
3. Es wird nicht als zwei halbe Highlights gezählt. Es gibt ausschließlich ganze Highlight-Ereignisse; eine Erfassung mit Anzahl 0,5 ist nicht vorgesehen.
4. Für jeden Spieltag wird eine Abrechnungsoption für Doppel-Shortlegs festgelegt:
   - **Doppel-Shortleg-Option A – beide Werfer vollständig beitragsfrei**
   - **Doppel-Shortleg-Option B – beide Werfer zahlen jeweils die Hälfte ihres normalen Beitrags**
5. Die Einstellung befindet sich unterhalb des Mitglieder-Highlight-Rasters eines Spieltags.
6. Die gewählte Einstellung wird automatisch als Voreinstellung für alle künftig angelegten Spieltage übernommen. Wird die Einstellung eines Spieltags geändert, gilt sie zugleich als neue Voreinstellung für danach angelegte Spieltage.
7. Die Einstellung gilt für alle Doppel-Shortlegs des jeweiligen Spieltags. Einzelne Doppel-Shortlegs können nicht von der Spieltagseinstellung abweichen.
8. Wird die Einstellung eines Spieltags geändert, werden alle bereits erfassten Doppel-Shortlegs dieses Spieltags neu berechnet. Die Änderung wird vor dem Speichern mit ihren Auswirkungen angezeigt.
9. Bei Doppel-Shortleg-Option B wird jeder halbe Betrag einzeln auf den nächsten vollen Cent aufgerundet.
10. Die Wahl der Option darf nicht dazu führen, dass das Doppel-Shortleg als zwei Highlights gezählt wird. Es bleibt ein Ereignis mit zwei Werfern.
11. Ein Doppel-Shortleg bleibt auch dann ein Ereignis mit zwei Werferpositionen, wenn einer oder beide Werfer endgültig gelöscht wurden.

### 4.5 Bearbeiten und Löschen von Highlights

1. Einzelne Highlights müssen bearbeitbar sein.
2. Falsch eingetragene Werte müssen direkt korrigiert werden können.
3. Einzelne Highlights müssen löschbar sein.
4. Beim Löschen erscheint eine Bestätigung.
5. Beitragsberechnungen und Statistiken werden anschließend automatisch aktualisiert.
6. Wird der konkrete Wert eines Highlights geändert, wird seine Preiszuordnung nach den Regeln in 3.7 neu ermittelt; eine bestehende Preis-Beibehaltung wird beendet. Fällt der neue Wert keiner gültigen Regel zu, wird das Highlight als „keine gültige Preisregel“ markiert.
7. Wird der Werfer eines Highlights geändert, werden die Beiträge und Sollbeträge neu berechnet.
8. Beispiel: Wenn versehentlich zwei 18-Darter statt eines 18-Darters eingetragen wurden, muss sich der Eintrag einfach korrigieren lassen.

## 5. Zentrale Beitragsberechnung

### 5.1 Definitionen

- `P` = Menge der für den Spieltag beitragspflichtigen Mitglieder.
- `N = |P|` = Anzahl der beitragspflichtigen Mitglieder.
- `T` = Menge der Werfer des Ereignisses (bei Einzel: genau 1, bei Doppel: genau 2).
- `p` = Preis pro beitragspflichtigem Mitglied in Cent, abgeleitet aus dem effektiv gültigen Preis (beibehaltener Preis oder aktuell zugeordnete Preisregel).
- `ceil(x)` = Aufrunden auf den nächsten ganzzahligen Cent.

### 5.2 Allgemeine Berechnungsregel

Für jedes Mitglied `m` gilt:

- Ist `m` nicht in `P`, ist sein Beitrag für dieses Ereignis **0**, auch wenn `m` ein Werfer ist.
- Ist `m` in `P` und nicht in `T`, zahlt `m` den vollen Preis `p`.
- Ist `m` in `P` und in `T`, gilt je nach Ereignistyp:
  - Einzel-Highlight: Beitrag **0**.
  - Doppel-Shortleg-Option A: Beitrag **0**.
  - Doppel-Shortleg-Option B: Beitrag **ceil(p / 2)**.

Die Gesamteinnahme des Ereignisses ist die Summe der Beiträge aller beitragspflichtigen Mitglieder:

`C = Σ_{m ∈ P} c(m)`

Hat ein Highlight den Status „keine gültige Preisregel“, wird für dieses Ereignis kein Beitrag berechnet. Es wird in den monetären Summen nicht berücksichtigt.

### 5.3 Einzel-Highlight

- Werfer (beitragspflichtig): 0 Cent.
- Alle anderen beitragspflichtigen Mitglieder: `p` Cent.
- Werfer nicht beitragspflichtig: alle beitragspflichtigen Mitglieder zahlen `p`.
- Gesamteinnahme bei beitragspflichtigem Werfer: `(N − 1) × p`.
- Gesamteinnahme bei nicht beitragspflichtigem Werfer: `N × p`.

### 5.4 Doppel-Shortleg-Option A

- Beide Werfer, sofern beitragspflichtig: 0 Cent.
- Alle anderen beitragspflichtigen Mitglieder: `p` Cent.
- Nicht beitragspflichtige Werfer: 0 Cent.
- Gesamteinnahme, wenn beide Werfer beitragspflichtig sind: `(N − 2) × p`.
- Gesamteinnahme, wenn ein Werfer nicht beitragspflichtig ist: `(N − 1) × p`.
- Gesamteinnahme, wenn beide Werfer nicht beitragspflichtig sind: `N × p`.

### 5.5 Doppel-Shortleg-Option B

- Jeder beitragspflichtige Werfer zahlt `ceil(p / 2)` Cent.
- Jeder nicht beitragspflichtige Werfer zahlt 0 Cent.
- Alle anderen beitragspflichtigen Mitglieder zahlen `p` Cent.
- Gesamteinnahme, wenn beide Werfer beitragspflichtig sind: `(N − 2) × p + 2 × ceil(p / 2)`.
- Gesamteinnahme, wenn ein Werfer nicht beitragspflichtig ist: `(N − 1) × p + ceil(p / 2)`.
- Gesamteinnahme, wenn beide Werfer nicht beitragspflichtig sind: `N × p`.

**Rundung:** Jeder halbe Betrag wird einzeln auf den nächsten vollen Cent aufgerundet. Bei einem ungeraden Centbetrag kann die Summe der beiden Werferbeiträge dadurch um 1 Cent über dem mathematischen Halbierungswert liegen. Das ist beabsichtigt und kein Rundungsfehler.

Beispiel: Preis `0,75 €` = 75 Cent. Die Hälfte ist 37,5 Cent. Jeder beitragspflichtige Werfer zahlt aufgerundet **0,38 €**. Bei sieben beitragspflichtigen Mitgliedern und zwei beitragspflichtigen Werfern beträgt die Gesamteinnahme:

`5 × 75 + 2 × 38 = 375 + 76 = 451 Cent = 4,51 €`.

### 5.6 Summen und Sollbeträge

1. Soll je Mitglied und Spieltag = Summe aller individuellen Beiträge dieses Mitglieds an diesem Spieltag.
2. Saison-Soll je Mitglied = Summe der Spieltags-Sollbeträge dieses Mitglieds.
3. Saison-Gesamtbetrag = Summe der Saison-Sollbeträge aller Mitglieder.
4. Einzelne Beiträge müssen nicht manuell eingetragen werden. Die Software berechnet alle Beträge automatisch.
5. Es gibt keine gespeicherten tatsächlichen Zahlungen und keine daraus abgeleiteten offenen Beträge oder Guthaben.
6. Sind Highlights als „keine gültige Preisregel“ markiert, werden die betroffenen Summen als unvollständig gekennzeichnet. Es wird kein Ersatzpreis geschätzt.

### 5.7 Beispielrechnung Einzel

Sieben beitragspflichtige Mitglieder:

- Hannes wirft einen 17-Darter, Preis 0,50 € pro Kopf.
- Maurice wirft einen 20-Darter, Preis 0,20 € pro Kopf.
- Nico wirft ein Highfinish, Preis 0,60 € pro Kopf.

Sollbeträge:

- Hannes: 0,20 € + 0,60 € = **0,80 €**
- Maurice: 0,50 € + 0,60 € = **1,10 €**
- Eugen: 0,50 € + 0,20 € + 0,60 € = **1,30 €**
- Sven: **1,30 €**
- Markus: **1,30 €**
- Christian: **1,30 €**
- Nico: 0,50 € + 0,20 € = **0,70 €**

Gesamteinnahme: **7,80 €**.

Kontrollformel:

`7 × (0,50 + 0,20 + 0,60) − (0,50 + 0,20 + 0,60) = 7,80 €`

### 5.8 Beispielrechnung Doppel-Shortleg

Sieben beitragspflichtige Mitglieder, A und B werfen gemeinsam ein Shortleg mit 1,00 € Preis pro Kopf.

Doppel-Shortleg-Option A:

- A: 0,00 €
- B: 0,00 €
- übrige fünf Mitglieder: je 1,00 €
- Kasse: **5,00 €**

Doppel-Shortleg-Option B:

- A: 0,50 €
- B: 0,50 €
- übrige fünf Mitglieder: je 1,00 €
- Kasse: **6,00 €**

In der Gesamtstatistik zählt dies in beiden Fällen als genau ein Doppel-Shortleg. In den persönlichen Statistiken zählt es für A und B jeweils als ein geworfenes Doppel-Shortleg.

## 6. Spieltage

1. Ein Spieltag besitzt einen verpflichtenden Namen.
2. Optional sind: Datum, Gegner, Spielorttyp (Heim/Auswärts), Uhrzeit und Notiz.
3. **Es gibt keinen Status „offen“ oder „abgeschlossen“ für Spieltage.** Spieltage können angelegt und bearbeitet werden. Sie müssen nicht abgeschlossen werden.
4. Ein Spieltag kann angelegt werden, bevor Highlights erfasst wurden.
5. Die beitragspflichtigen Mitglieder eines Spieltags werden beim Anlegen als Snapshot übernommen (siehe Abschnitt 2.2).
6. Spieltage erhalten automatisch fortlaufende Nummern.
7. Die Reihenfolge darf nachträglich geändert werden.
8. Die Reihenfolge hat keinerlei Einfluss auf Beitragsberechnungen oder sonstige fachliche Funktionen. Sie dient ausschließlich der Übersicht.
9. Mehrere Spieltage dürfen denselben Namen haben. Es gibt keine technische Eindeutigkeitsbeschränkung für Spieltagsnamen.
10. Ein Spieltag kann jederzeit endgültig gelöscht werden. Enthält er bereits Highlights oder andere Daten, ist vor dem Löschen eine deutliche Warnung mit zusätzlicher Bestätigung erforderlich. Nach bestätigtem Löschen werden der Spieltag und sämtliche zugehörigen Daten endgültig gelöscht. Es gibt kein Archiv und keine Wiederherstellungsmöglichkeit. Die Löschung muss auch in der Datenbank tatsächlich erfolgen.
11. Es gibt keine Sperre durch einen „abgeschlossenen“ Zustand. Jede Bearbeitung ist möglich; bei Löschungen und bei Änderungen mit Auswirkungen auf bestehende Daten zeigt die Anwendung die Auswirkungen an und verlangt eine Bestätigung.
12. Doppel-Shortlegs werden in der Spieltagsansicht ausschließlich über „Highlight hinzufügen“ mit der Art „Doppel-Shortleg“ erfasst.

## 7. Preisänderungen, Neuberechnung und Preisregel-Löschung

### 7.1 Preis- und Bereichsänderungen

1. Preisregeln können während einer Saison geändert werden.
2. Jede Änderung an Preisen, Wertebereichen, Kategorien oder am Aktivstatus stößt eine vollständige Neuberechnung an.
3. Sind keine Highlights tatsächlich betroffen, wird direkt gespeichert. Es gibt keine unnötige Beibehaltungsentscheidung.
4. Sind Highlights betroffen, stehen zwei Strategien zur Wahl:
   - **Alle Highlights aktualisieren (`recalculate`):** Alle Highlights werden nach den neuen Regeln neu berechnet; eine frühere Preis-Beibehaltung wird beendet.
   - **Bisherige Preise beibehalten (`retain`):** Die betroffenen, noch nicht beibehaltenen Highlights halten ihre bisherige Preiszuordnung und ihren bisherigen Preis fest. Bereits beibehaltene Preise werden nicht überschrieben. Hatte ein betroffenes Highlight bisher keinen gültigen Preis, wird es nach den neuen Regeln zugeordnet.
5. Vor dem Speichern zeigt die Anwendung die Auswirkungen an:
   - welche Preisregel geändert wird,
   - alten und neuen Bereich/Preis/Kategorie/Status,
   - Anzahl betroffener Highlights,
   - betroffene Spieltage,
   - Preisentwicklung und die finanzielle Auswirkung auf die Kasse, soweit berechenbar.
6. Die Vorschau verwendet dieselbe Kernlogik wie die spätere Änderung; die angezeigten Summen passen immer zur gewählten Strategie.
7. Kann ein Highlight nach der Änderung keiner gültigen Regel mehr zugeordnet werden und wird keine Beibehaltung gewählt, wird es als „keine gültige Preisregel“ markiert (siehe 3.7).

### 7.2 Definition „betroffene Highlights“

1. Ein Highlight ist betroffen, wenn sich seine effektive Preiszuordnung – Regel und Preis – durch eine vollständige Neuberechnung tatsächlich ändern würde.
2. Reine Änderungen an Feldern ohne Auswirkung auf Regel oder Preis gelten nicht als Betroffenheit.
3. Die Anzeige „betroffen“ dient der transparenten Darstellung der Auswirkungen und steuert, ob eine Beibehaltungsentscheidung erforderlich ist.
4. Wenn durch eine Neuberechnung ein Ereignis keiner gültigen Regel mehr zugeordnet werden kann, wird kein Preis erfunden. Das Ereignis wird als „keine gültige Preisregel“ markiert.

### 7.3 Preisregel löschen

1. Eine Preisregel kann endgültig gelöscht werden.
2. Vor der Löschung werden Anzahl und Spieltage der betroffenen Highlights sowie die voraussichtlichen Auswirkungen angezeigt.
3. Es stehen drei Strategien zur Verfügung:
   - **Highlights löschen (`delete-highlights`):** Betroffene Highlights und ihre Werferzuordnungen werden endgültig gelöscht; nicht betroffene Highlights bleiben unverändert.
   - **Highlights neu bewerten (`keep-highlights`):** Die Regel wird gelöscht; nur die betroffenen Highlights werden gegen die verbleibenden Regeln neu ausgewertet. Eine frühere Preis-Beibehaltung wird dabei beendet. Sie werden einer anderen aktiven Regel zugeordnet oder als „keine gültige Preisregel“ markiert.
   - **Bisherige Preise beibehalten (`keep-prices`):** Die Regel wird gelöscht; die betroffenen Highlights behalten ihre bisherige Preiszuordnung und ihren bisherigen Preis als Momentaufnahme. Nicht betroffene Highlights bleiben unverändert.
4. Als betroffen gelten alle Highlights, deren Kategorie und konkreter Wert aktuell in den Wertebereich der Regel fallen, unabhängig davon, ob sie bereits als unzugeordnet markiert sind.
5. Bei `keep-prices` wird ein Verweis auf die gelöschte Regel am Highlight auf `NULL` gesetzt; die Momentaufnahme bleibt gültig und wird weiterhin abgerechnet.
6. Die Löschung, die Neu-Zuordnungen und das Speichern erfolgen in einer Transaktion. Bei einem Fehler wird nichts teilweise gespeichert.
7. Die bisherigen historischen Werte dürfen nicht unbemerkt verändert werden. Die automatische Neuberechnung nach einer Preis- oder Bereichsänderung ist ausdrücklich gewollt und wird vor dem Speichern transparent angezeigt.

### 7.4 Unzugeordnete Highlights

1. Ein Highlight ohne gültige Preisregel bleibt in der Datenbank erhalten.
2. Es hat keinen Preis und erzeugt keinen Beitrag.
3. Es wird in den monetären Summen nicht berücksichtigt; die betroffenen Summen werden als unvollständig gekennzeichnet.
4. Es zählt in den Highlight-Anzahlen und in den persönlichen Statistiken.
5. Es kann bearbeitet oder gelöscht werden.
6. Wird der Wert korrigiert oder eine passende aktive Regel angelegt bzw. reaktiviert, wird es bei der nächsten Zuordnung automatisch wieder zugeordnet.
7. Es gibt keine manuelle Preiszuweisung.

### 7.5 Beibehaltener Preis in Abrechnung und Statistik

1. Ein beibehaltener Preis wird wie ein regulärer Preis abgerechnet.
2. In der Ereignisliste und der Doppel-Shortleg-Tabelle wird er dezent als „beibehalten“ gekennzeichnet.
3. Die Regelstatistik führt beibehaltene Highlights mit der Momentaufnahme auch dann weiter, wenn die ursprüngliche Regel gelöscht wurde.
4. Ein beibehaltener Preis ist keine Zusage für die gesamte Saison: Eine spätere vollständige Neuberechnung kann ihn aktualisieren.

## 8. Saisonübersicht und Statistik

### 8.1 Mitgliederübersicht

Für jedes aktive und relevante ehemalige Mitglied:

- Gesamtbetrag pro Mitglied für die gesamte Saison,
- Anzahl eigener Highlights,
- Erkennbarkeit als aktiv oder ehemalig.

Endgültig gelöschte Mitglieder erscheinen nicht mehr als Personen. Ihre Highlights ohne Mitgliedsbezug bleiben in Gesamt- und Regelstatistiken enthalten, werden aber keinem Mitglied mehr persönlich zugerechnet.

### 8.2 Spieltagsübersicht

Für jeden angelegten Spieltag:

- Nummer/Reihenfolge,
- Name,
- Datum,
- Gegner,
- Heim/Auswärts,
- Uhrzeit,
- Gesamtbetrag der Mannschaft für diesen Spieltag,
- Anzahl Highlights.

Ein Klick öffnet den Spieltag mit vollständiger Detailansicht.

### 8.3 Saisonkennzahlen

- Gesamtbetrag aller Mitglieder zusammen,
- Aufschlüsselung nach Spieltag,
- Aufschlüsselung nach Highlight-Art,
- Gesamtzahl der Highlights,
- Anzahl der Highlights ohne gültige Preisregel und Kennzeichnung der betroffenen Summen als unvollständig.

### 8.4 Highlight-Statistik

- Anzahl nach Kategorie und Regel,
- Anzahl pro Werfer,
- Doppel-Shortlegs als ein Ereignis mit zwei zugeordneten Werfern,
- optionale Filter nach Spieltag, Kategorie und Mitglied.

**Zählregel für Doppel-Shortlegs:**

- In der Gesamtstatistik zählt ein Doppel-Shortleg als **ein** Ereignis.
- In den persönlichen Statistiken zählt es für **beide Werfer jeweils als ein** geworfenes Doppel-Shortleg.

## 9. Geld, Rundung und Formate

1. Alle Geldbeträge werden intern als ganzzahlige Centbeträge gespeichert und berechnet.
2. Es dürfen keine binären Fließkommazahlen für Geldberechnungen verwendet werden.
3. Bei hälftiger Beitragsberechnung eines Doppel-Shortlegs wird jeder halbe Betrag einzeln auf den nächsten vollen Cent aufgerundet.
4. Die Summe der Beiträge eines Ereignisses ist die Summe der individuellen Beiträge. Bei Doppel-Shortleg-Option B kann sie durch das Aufrunden um bis zu 1 Cent über dem mathematischen Halbierungswert liegen. Das ist beabsichtigt.
5. Die Benutzeroberfläche ist vollständig auf Deutsch.
6. Währung ist ausschließlich Euro (€).
7. Es gelten deutsche Zahlen- und Datumsformate, z. B. `1.234,56 €` und `05.12.2026`.

## 10. Datenintegrität und Historie

1. Jeder Datensatz gehört genau zu einem Mannschaftsprofil.
2. Highlights verweisen auf konkrete Mitglieder und auf eine aktuell zugeordnete Preisregel (nullable). Regulär gibt es keinen festgeschriebenen Preis-Snapshot; eine vorübergehende Preis-Beibehaltung ist die ausdrücklich benannte Ausnahme.
3. Archivierte Mitglieder dürfen nicht aus historischen Daten verschwinden, außer der zugehörige Spieltag wird ausdrücklich endgültig gelöscht. Endgültig gelöschte Mitglieder können ihre Highlights mit historischem Werfernamen behalten.
4. Preisänderungen und Preisregel-Löschungen mit Auswirkungen auf bestehende Highlights erfordern eine transparente Anzeige der Auswirkungen und eine ausdrückliche Strategiewahl.
5. Ein separates Änderungsprotokoll ist in Version 1 nicht vorgesehen.
6. Eine endgültige Löschung eines Spieltags entfernt den Spieltag und alle zugehörigen Daten (Mitglieder-Snapshots, Highlights, Werferzuordnungen) dauerhaft. Das ist die einzige beabsichtigte Ausnahme vom Grundsatz der Historienbewahrung neben der ausdrücklich gewählten Mitgliederlöschung.
7. Es gibt keine Zahlungsdaten, keine Zahlungserfassung und keine daraus abgeleiteten offenen Beträge oder Guthaben.
8. Bestehende `.hkc`-Dateien der Schema-Version 1 werden vor dem ersten Speichern migriert; die Migration erhält alle fachlichen Daten und legt vorher eine Sicherungskopie an.

## 11. Klärungsstand

Alle fachlichen Fragen Q-01 bis Q-08 sind geklärt. Es verbleiben keine offenen fachlichen Fragen.
