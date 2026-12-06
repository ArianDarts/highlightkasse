# TEST_PLAN – Fachliche Tests und Abnahmekriterien

Diese Tests sind verbindliche Beispiele. Die Implementierung muss sie automatisiert abdecken, soweit technisch sinnvoll. Die Entscheidungen Q-01 bis Q-08 sind verbindlich eingearbeitet; es verbleiben keine offenen fachlichen Fragen.

## 1. Preisregeln

1. Highscore 171–180 und 180–180 dürfen nicht gleichzeitig existieren (inklusive Grenzen).
2. Highfinish 100–119 und 120–129 dürfen gleichzeitig existieren.
3. Shortleg 15–17 und 18–20 dürfen gleichzeitig existieren.
4. Highscore 171–180 und Highfinish 171–180 dürfen nebeneinander existieren.
5. Untergrenze größer als Obergrenze wird abgelehnt.
6. Untergrenze und Obergrenze dürfen 0 sein; negative Werte werden abgelehnt.
7. Ein Preis von 0,00 € ist erlaubt und wird nicht durch technische Validierung verhindert.
8. Ein negativer Preis wird abgelehnt.
9. Ein Highlightwert ohne passende Regel wird nicht automatisch abgerechnet; die Anwendung zeigt „keine gültige Preisregel“ und erfindet keinen Preis.
10. Eine deaktivierte Regel gilt nicht für neue Highlights.
11. Die Überschneidungsprüfung gilt auch für inaktive Regeln; eine inaktive Regel kann nicht durch Reaktivierung eine Überschneidung erzeugen.
12. Mehrere Spieltage dürfen denselben Namen haben; es gibt keine Eindeutigkeitsprüfung für Spieltagsnamen.
13. Mehrere Mitglieder dürfen denselben Namen haben; die Identifikation erfolgt über die ID.
14. Es gibt kein Statusfeld „offen“/„abgeschlossen“ für Spieltage. Ein Spieltag kann ohne Abschluss angelegt und bearbeitet werden.

## 2. Einzel-Abrechnung

Sieben beitragspflichtige Mitglieder. Drei Highlights mit konkreten Werten:

- Hannes: 17-Darter, Preis 50 Cent
- Maurice: 20-Darter, Preis 20 Cent
- Nico: Highfinish, Preis 60 Cent

Erwartete Sollbeträge:

- Hannes: 80 Cent
- Maurice: 110 Cent
- Eugen: 130 Cent
- Sven: 130 Cent
- Markus: 130 Cent
- Christian: 130 Cent
- Nico: 70 Cent

Gesamt: 780 Cent.

Zusätzliche Tests:

- Ein nicht beitragspflichtiger Werfer zahlt für sein eigenes Ereignis nichts; alle beitragspflichtigen Mitglieder zahlen den vollen Preis.
- Ein beitragspflichtiger Werfer zahlt für sein eigenes Ereignis nichts; alle anderen beitragspflichtigen Mitglieder zahlen den vollen Preis.
- Ein Mitglied kann mehrere Highlights werfen; die Befreiung gilt nur für das jeweilige Ereignis.

## 3. Doppel-Shortleg

Sieben beitragspflichtige Mitglieder. Ein Doppel-Shortleg mit Preis 100 Cent, Werfer A und B.

Option A – beide befreit:

- A: 0
- B: 0
- fünf andere: je 100
- Gesamteinnahme: 500 Cent
- Gesamtstatistik: 1 Highlight
- Persönliche Statistik: A +1, B +1

Option B – Hälfte je Werfer:

- A: 50
- B: 50
- fünf andere: je 100
- Gesamteinnahme: 600 Cent
- Gesamtstatistik: 1 Highlight
- Persönliche Statistik: A +1, B +1

Rundung bei Option B:

- Preis 75 Cent: Hälfte 37,5 Cent; jeder beitragspflichtige Werfer zahlt 38 Cent. Bei sieben beitragspflichtigen Mitgliedern und zwei beitragspflichtigen Werfern: `5 × 75 + 2 × 38 = 451 Cent`.
- Preis 101 Cent: jeder beitragspflichtige Werfer zahlt 51 Cent. Bei sieben beitragspflichtigen Mitgliedern: `5 × 101 + 2 × 51 = 607 Cent`.
- Preis 1 Cent: jeder beitragspflichtige Werfer zahlt 1 Cent. Bei sieben beitragspflichtigen Mitgliedern: `5 × 1 + 2 × 1 = 7 Cent`.
- Die Summe der beiden Werferbeiträge darf bei ungeradem Preis um 1 Cent über dem mathematischen Halbierungswert liegen. Das ist beabsichtigt.

Zusätzliche Tests:

- Derselbe Spieler darf nicht beide Werferpositionen belegen.
- Drei Werfer sind nicht erlaubt.
- Highscore/Highfinish als Doppel sind nicht erlaubt.
- Ein Doppelereignis darf in der Gesamtstatistik nicht doppelt gezählt werden.
- In der persönlichen Statistik zählt es für beide Werfer jeweils als ein geworfenes Doppel-Shortleg.
- Highlight-Anzahlen sind immer ganze Ereignisse; 0,5 als Highlight-Anzahl ist nicht zulässig.
- Ein nicht beitragspflichtiger Werfer zahlt bei Option A und B nichts; die übrigen beitragspflichtigen Mitglieder zahlen nach der allgemeinen Regel.
- Ein Doppel-Shortleg mit einem nicht beitragspflichtigen Werfer und einem beitragspflichtigen Werfer bei Option B: Der beitragspflichtige Werfer zahlt `ceil(p/2)`, die übrigen beitragspflichtigen Mitglieder zahlen `p`.
- Ein Doppel-Shortleg mit zwei nicht beitragspflichtigen Werfern: Alle beitragspflichtigen Mitglieder zahlen `p`.
- Die Doppel-Shortleg-Option hat genau zwei Auswahlmöglichkeiten: beide vollständig beitragsfrei oder beide zahlen die Hälfte. Es gibt keine dritte Option.
- Die gewählte Option eines Spieltags wird als Voreinstellung für danach neu angelegte Spieltage übernommen.
- Eine Änderung der Spieltagseinstellung berechnet alle bereits erfassten Doppel-Shortlegs dieses Spieltags neu.
- Einzelne Doppel-Shortlegs können nicht von der Spieltagseinstellung abweichen.

## 4. Anwesenheit und Beitragspflicht

- Es gibt keine allgemeine Anwesenheitskontrolle.
- Ein Mitglied ist am Spieltag abwesend, bleibt aber beitragspflichtig. Es muss weiterhin für alle fremden Highlights seinen Beitrag leisten.
- Die Beitragspflicht ergibt sich aus dem Beitragspflichten-Snapshot des Spieltags.
- Es gibt kein Kennzeichen „mindestens ein Spiel bestritten“; für die Austrittsoption B ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich.

## 5. Mitglieder-Snapshots, Archivierung und Reaktivierung

### 5.1 Snapshots

- Beim Anlegen eines Spieltags werden die zu diesem Zeitpunkt geführten Mitglieder übernommen.
- Ein neu angelegtes Mitglied wird nicht automatisch in bereits angelegte Spieltage aufgenommen.
- Ein neu angelegtes Mitglied darf aber auf einem bereits angelegten Spieltag als Werfer ausgewählt werden.
- Bereits angelegte Spieltage bleiben hinsichtlich ihrer Mitglieder unverändert, außer durch die ausdrücklich definierte Archivierung (5.2).
- Eine Namensänderung verändert den `display_name_snapshot` bereits angelegter Spieltage nicht.
- Neue Spieltage verwenden den aktuellen Namen.
- Ein archiviertes Mitglied bleibt in historischen Spieltagen und Highlights erhalten.
- Ein reaktiviertes Mitglied erscheint nur auf neu angelegten Spieltagen wieder automatisch; bestehende Spieltage bleiben hinsichtlich ihrer Mitglieder unverändert.

### 5.2 Archivierung – Austrittsoption A und B

- Es gibt genau zwei Archivierungsoptionen: A („Beitrag für alles“) und B („Nur gespielte Spieltage“).
- Option A: Das Mitglied bleibt für alle bereits angelegten Spieltage beitragspflichtig; `is_liable = 1` wird für alle bestehenden Spieltage gesetzt, auch wenn das Mitglied dort ursprünglich nicht im Snapshot enthalten war.
- Option A: Das Mitglied bleibt auch für alle künftig angelegten Spieltage beitragspflichtig.
- Option B: Das Mitglied bleibt für alle Spieltage beitragspflichtig, die bis zu seinem Ausscheiden angelegt wurden und zu denen es gehört. Für Spieltage, die nach dem Ausscheiden angelegt werden, entfällt die Beitragspflicht.
- Option B: Bereits angelegte Spieltage bleiben hinsichtlich der Beitragspflicht unverändert; das Mitglied wird in künftig angelegten Spieltagen nicht mehr übernommen.
- Option B: Es ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich; es gibt kein Kennzeichen `has_played`.
- Beispiel: Scheidet ein Mitglied nach dem fünften angelegten Spieltag aus, bleibt es für die Spieltage 1–5 beitragspflichtig, nicht aber für später angelegte Spieltage.
- Archivierte Mitglieder erscheinen nicht mehr im Mitglieder-Raster und nicht mehr in der Werferauswahl.
- Archivierte Mitglieder mit Option A erscheinen weiterhin in der Abrechnungsliste bestehender und künftiger Spieltage als beitragspflichtig.
- Archivierte Mitglieder mit Option B erscheinen in der Abrechnungsliste der Spieltage bis zum Ausscheiden als beitragspflichtig, nicht aber in später angelegten Spieltagen.
- Die bisherige Historie bleibt erhalten; das Mitglied wird nicht physisch gelöscht.

### 5.3 Reaktivierung

- Ein reaktiviertes Mitglied erscheint wieder in der aktiven Mitgliederverwaltung.
- Es erscheint nur auf neu angelegten Spieltagen wieder automatisch im Raster und in der Werferauswahl.
- Bereits angelegte Spieltage bleiben hinsichtlich ihrer Mitglieder und Beitragspflicht unverändert.
- Die frühere Austrittsoption bleibt als historische Angabe erhalten.

### 5.4 Werferauswahl

- Archivierte Mitglieder können nicht als Werfer ausgewählt werden.
- Mitglieder, die erst nach dem Anlegen des Spieltags angelegt wurden, dürfen als Werfer ausgewählt werden.
- Der Name eines solchen Werfers wird zum Zeitpunkt der Auswahl am Highlight gespeichert.
- Eine spätere Namensänderung verändert die historische Anzeige dieses Highlights nicht.
- Für Werfer, die im Snapshot des Spieltags enthalten sind, gilt der damalige Snapshot-Name auch in Highlight-Anzeigen.

## 6. Preisänderungen, Neuberechnung und Preisregel-Löschung

### 6.1 Automatische Neuberechnung bei Preis- oder Bereichsänderung

- Jede Änderung an einem Preis oder an einem Wertebereich berechnet alle vorhandenen Highlights über alle Spieltage hinweg neu.
- Es gibt keine Auswahl „Nur zukünftige Highlights ändern“.
- Es gibt keine dauerhaft gespeicherten alten Preise; der Preis wird immer aus der aktuellen Regel abgeleitet.
- Vergangene Spieltage werden genauso neu berechnet wie aktuelle.
- Die Neuberechnung erfolgt in ganzzahligen Cent-Beträgen.
- Vor dem Speichern werden die Auswirkungen angezeigt (betroffene Highlights, Spieltage, finanzielle Auswirkung).
- Die Neuberechnung erfolgt nach Bestätigung automatisch und ist nicht optional.

### 6.2 Zuordnung nach einer Änderung

- Hat ein Highlight bereits eine zugeordnete Regel, die noch existiert und deren Bereich den Wert enthält, bleibt diese Regel maßgeblich – auch wenn sie inaktiv ist.
- Andernfalls wird eine aktive Regel derselben Kategorie gesucht, deren Bereich den Wert enthält.
- Gibt es genau eine passende aktive Regel, wird das Highlight dieser Regel zugeordnet.
- Gibt es keine passende aktive Regel, wird `rule_id = NULL` gesetzt („keine gültige Preisregel“).
- Ein Highlight ohne gültige Preisregel hat keinen Preis und erzeugt keinen Beitrag.
- Es wird in den monetären Summen nicht berücksichtigt; die betroffenen Summen werden als unvollständig gekennzeichnet.
- Es zählt in den Highlight-Anzahlen und persönlichen Statistiken.
- Es bleibt bearbeitbar und löschbar.
- Wird später eine passende aktive Regel angelegt oder reaktiviert, wird es bei der nächsten Neuberechnung automatisch wieder zugeordnet.
- Es gibt keine manuelle Preiszuweisung.

### 6.3 Preisregel deaktivieren/reaktivieren

- Eine deaktivierte Regel gilt nicht für neue Highlights.
- Bereits vorhandene Highlights, die einer inaktiven Regel zugeordnet sind, behalten diese Zuordnung und ihren Preis.
- Sie dürfen weiterhin bearbeitet werden, sofern die Bearbeitung fachlich sinnvoll möglich ist.
- Bei einer Wertänderung gilt 6.2: Bleibt der neue Wert im Bereich der inaktiven Regel, bleibt diese maßgeblich; andernfalls wird eine aktive Regel gesucht oder das Highlight wird unzugeordnet.
- Eine deaktivierte Regel kann reaktiviert werden, sofern keine Überschneidung entsteht.
- Eine Reaktivierung kann bisher unzugeordnete Highlights bei der nächsten Neuberechnung wieder zuordnen.

### 6.4 Preisregel löschen

- Beim Löschen einer Regel mit betroffenen Highlights erscheint ein Popup mit genau zwei Auswahlmöglichkeiten:
  - „Zugehörige Highlights ebenfalls löschen“
  - „Zugehörige Highlights behalten“
- Als zugehörig gelten alle Highlights, deren Kategorie und konkreter Wert aktuell in den Wertebereich der Regel fallen, unabhängig davon, ob sie bereits als unzugeordnet markiert sind.
- Bei „ebenfalls löschen“ werden die betroffenen Highlights und ihre Werferzuordnungen endgültig gelöscht; anschließend werden alle verbleibenden Highlights neu ausgewertet.
- Bei „behalten“ wird die Regel gelöscht; die Highlights bleiben erhalten und werden neu ausgewertet. Sie werden einer anderen aktiven Regel zugeordnet oder als „keine gültige Preisregel“ markiert.
- Die Entscheidung muss eindeutig und nachvollziehbar umgesetzt werden.

### 6.5 Wertänderung eines einzelnen Highlights

- Wird der konkrete Wert geändert, wird die Preiszuordnung nach 6.2 neu ermittelt.
- Fällt der neue Wert keiner gültigen Regel zu, wird das Highlight als „keine gültige Preisregel“ markiert.
- Wird der Werfer geändert, werden Beiträge und Sollbeträge neu berechnet.
- Ein bestehendes Highlight darf auch dann bearbeitet werden, wenn seine Regel inaktiv ist, sofern die Bearbeitung fachlich sinnvoll möglich ist.

## 7. Beitragsberechnung und Saisonaggregation

1. Saison-Soll je Mitglied = Summe der Spieltags-Sollbeträge.
2. Saison-Gesamtbetrag = Summe der Saison-Sollbeträge aller Mitglieder.
3. Aufschlüsselung nach Spieltag: Summe der Sollbeträge je Spieltag.
4. Aufschlüsselung nach Highlight-Art: Summe der Beiträge je Kategorie/Regel.
5. Ein Doppel-Shortleg zählt in der Gesamtstatistik einmal.
6. In der persönlichen Statistik zählt ein Doppel-Shortleg für beide Werfer jeweils einmal.
7. Es gibt keine gespeicherten Zahlungen, keine offenen Beträge und keine Guthaben.
8. Die Summe der individuellen Beiträge eines Ereignisses entspricht der Summe der Beiträge aller beitragspflichtigen Mitglieder.
9. Bei Option B kann die Ereignissumme bei ungeradem Preis um 1 Cent über dem mathematischen Halbierungswert liegen.
10. Sind Highlights ohne gültige Preisregel vorhanden, werden die betroffenen Summen als unvollständig gekennzeichnet; es wird kein Ersatzpreis geschätzt.

## 8. Profile, Dateien und endgültiges Löschen

### 8.1 Profile

- Neues Profil erstellen.
- Daten speichern (automatisch).
- Anwendung schließen.
- Datei erneut öffnen.
- Mitglieder, Preise, Spieltage und Highlights stimmen überein.
- Zweite Mannschaftsdatei öffnen, ohne Daten der ersten zu vermischen.
- Es ist immer nur eine Saison gleichzeitig geöffnet.
- Datei kopieren und auf einem anderen Rechner öffnen.
- Beschädigte Datei wird nicht stillschweigend überschrieben.
- Inkompatible Schema-Version wird verständlich gemeldet.

### 8.2 Automatisches Speichern

- Jede Änderung wird unmittelbar und transaktional gespeichert.
- Es gibt keinen manuellen Speichern-Button.
- Ein Speicherfehler wird sichtbar angezeigt.
- Ein unerwartetes Programmende führt nicht zu einem halb gespeicherten Mehrfachdatensatz.
- Massen-Neuberechnungen nach Preisänderungen erfolgen transaktional.

### 8.3 Endgültiges Löschen eines Spieltags

- Ein Spieltag ohne Daten kann gelöscht werden.
- Ein Spieltag mit Highlights oder anderen Daten kann nur nach deutlicher Warnung und zusätzlicher Bestätigung gelöscht werden.
- Nach dem Löschen sind der Spieltag, seine Mitglieder-Snapshots, Highlights und Werferzuordnungen endgültig entfernt.
- Es gibt kein Archiv und keine Wiederherstellung.
- Die Löschung ist in der Datenbank tatsächlich erfolgt.
- Summen und Statistiken werden neu berechnet.

## 9. PDF-Exporte

1. Gesamtabrechnung der Saison wird erzeugt.
2. Abrechnung eines einzelnen Spieltags wird erzeugt.
3. Mitgliederstatistik wird erzeugt.
4. Saisonübersicht mit allen Highlights wird erzeugt.
5. Mannschaftsname und Saisonbezeichnung sind enthalten.
6. Sollbeträge, Highlight-Anzahlen und Summen stimmen mit der Anwendung überein.
7. Highlights ohne gültige Preisregel werden als solche ausgewiesen; betroffene Summen sind als unvollständig gekennzeichnet.
8. Deutsche Betrags- und Datumsformate werden verwendet.
9. Umlaute und Eurozeichen werden korrekt dargestellt.
10. PDFs sind lesbar und druckbar.

## 10. Abnahmekriterien

Version 1 gilt erst als fertig, wenn:

- alle Kernfunktionen vorhanden sind,
- alle fachlichen Tests bestanden sind,
- keine bekannten kritischen Fehler bei Geldberechnung oder Historisierung bestehen,
- Windows-Build erfolgreich erstellt wurde,
- Anwendung auf einem Windows-10/11-System ohne Entwicklungsumgebung startet,
- ein Profil exportiert/kopiert und erneut geöffnet werden kann,
- alle vier PDF-Exporte funktionieren,
- eine verständliche Bedien-/Build-Anleitung vorhanden ist,
- keine Zahlungsverwaltung und kein Änderungsprotokoll implementiert wurden,
- kein Excel-Import implementiert wurde,
- kein Spieltagsstatus „offen“/„abgeschlossen“ implementiert wurde,
- keine dauerhaft gespeicherten Highlight-Preise (Preis-Snapshots) implementiert wurden.

## 11. Klärungsstand

Alle fachlichen Fragen Q-01 bis Q-08 sind geklärt. Es verbleiben keine offenen Tests.

Zusätzliche Tests zur Austrittsoption B:

- Ein Mitglied scheidet nach dem fünften angelegten Spieltag aus. Es bleibt für die Spieltage 1–5 beitragspflichtig und ist an später angelegten Spieltagen nicht mehr beitragspflichtig.
- Für die Austrittsoption B werden keine einzelnen Spiele, Matches oder Legs erfasst; es existiert kein Feld `has_played`.
- Bereits angelegte Spieltage bleiben bei Option B hinsichtlich der Beitragspflicht unverändert.
- Ein archiviertes Mitglied mit Option B wird in künftig angelegten Spieltagen nicht mehr übernommen.
- Ein archiviertes Mitglied mit Option A bleibt auch in künftig angelegten Spieltagen beitragspflichtig.
