# TEST_PLAN – Fachliche Tests und Abnahmekriterien

Diese Tests sind verbindliche Beispiele. Die Implementierung muss sie automatisiert abdecken, soweit technisch sinnvoll. Die Entscheidungen Q-01 bis Q-08 sowie die Arbeitspakete WP1–WP11 sind verbindlich eingearbeitet; es verbleiben keine offenen fachlichen Fragen.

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
- Ein Doppel-Shortleg mit einem oder zwei endgültig gelöschten Werfern bleibt als ein Ereignis mit zwei Werferpositionen erhalten.

## 4. Anwesenheit und Beitragspflicht

- Es gibt keine allgemeine Anwesenheitskontrolle.
- Ein Mitglied ist am Spieltag abwesend, bleibt aber beitragspflichtig. Es muss weiterhin für alle fremden Highlights seinen Beitrag leisten.
- Die Beitragspflicht ergibt sich aus dem Beitragspflichten-Snapshot des Spieltags.
- Die Beitragspflicht eines vorhandenen Snapshot-Eintrags kann in der Spieltagsansicht über eine Checkbox geändert werden. Angehakt bedeutet beitragspflichtig, nicht angehakt bedeutet kein Beitrag an genau diesem Spieltag.
- Neue Spieltage übernehmen aktive Mitglieder sowie archivierte Mitglieder mit Austrittsoption A standardmäßig als beitragspflichtig. Archivierte Mitglieder mit vorhandenem Option-A-Snapshot erscheinen in der Checkbox-Liste.
- Ein nicht beitragspflichtiges Mitglied zahlt für fremde Highlights nichts, bleibt aber als Werfer auswählbar und kann eigene Highlights erzielen.
- Es gibt kein Kennzeichen „mindestens ein Spiel bestritten“; für die Austrittsoption B ist keine Erfassung einzelner Spiele, Matches oder Legs erforderlich.

## 5. Mitglieder-Snapshots, Archivierung, Reaktivierung und Löschung

### 5.1 Snapshots

- Beim Anlegen eines Spieltags werden die zu diesem Zeitpunkt geführten Mitglieder übernommen.
- Ein neu angelegtes Mitglied wird nicht automatisch in bereits angelegte Spieltage aufgenommen.
- Ein neu angelegtes Mitglied darf aber auf einem bereits angelegten Spieltag als Werfer ausgewählt werden.
- Bereits angelegte Spieltage bleiben hinsichtlich ihrer Mitglieder unverändert, außer durch die ausdrücklich definierte Archivierung (5.2), die manuelle Anpassung der Beitragspflicht in der Spieltagsansicht oder eine endgültige Mitgliedslöschung (5.5).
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
- Die bisherige Historie bleibt erhalten; das Mitglied wird beim Archivieren nicht physisch gelöscht.

### 5.3 Reaktivierung

- Ein reaktiviertes Mitglied erscheint wieder in der aktiven Mitgliederverwaltung.
- Es erscheint nur auf neu angelegten Spieltagen wieder automatisch im Raster und in der Werferauswahl.
- Bereits angelegte Spieltage bleiben hinsichtlich ihrer Mitglieder und Beitragspflicht unverändert.
- Die frühere Austrittsoption bleibt als historische Angabe erhalten.

### 5.4 Werferauswahl

- Archivierte und endgültig gelöschte Mitglieder können nicht als Werfer ausgewählt werden.
- Mitglieder, die erst nach dem Anlegen des Spieltags angelegt wurden, dürfen als Werfer ausgewählt werden.
- Der Name eines solchen Werfers wird zum Zeitpunkt der Auswahl am Highlight gespeichert.
- Eine spätere Namensänderung verändert die historische Anzeige dieses Highlights nicht.
- Für Werfer, die im Snapshot des Spieltags enthalten sind, gilt der damalige Snapshot-Name auch in Highlight-Anzeigen.
- Wird ein Mitglied gelöscht und seine Highlights bleiben erhalten, werden die Werfer als historisch gekennzeichnet und können nicht erneut als aktive Mitglieder gewählt werden.

### 5.5 Endgültige Mitgliedslöschung

- Es gibt genau zwei Strategien:
  - `delete-highlights`: Mitglied und alle Highlights, an denen es beteiligt ist, werden gelöscht.
  - `keep-highlights`: Mitglied wird gelöscht; alle Highlights bleiben mit historischem Werfernamen erhalten.
- Beide Strategien entfernen die Snapshot-Einträge des Mitglieds und damit seine Beitragspflicht.
- `delete-highlights` entfernt betroffene Einzel- und Doppel-Highlights vollständig. Ein Doppel-Shortleg wird als ganzes Ereignis gelöscht; es entstehen keine verwaisten Werferzeilen.
- `keep-highlights` setzt bei betroffenen Werfern `member_id = NULL` und behält `display_name_snapshot`.
- Ein Doppel-Shortleg bleibt nach `keep-highlights` auch dann ein Ereignis mit zwei Werferpositionen, wenn beide Werfer gelöscht wurden.
- Die verbleibenden Mitglieder werden aus den verbleibenden Daten neu berechnet.
- Highlights ohne Mitgliedsbezug bleiben in Gesamtzahlen, Kategorie-/Regelstatistiken und Spieltagsübersichten enthalten, werden aber keinem Mitglied mehr persönlich zugerechnet.
- Die Vorschau zeigt für beide Strategien: betroffene Highlights, Spieltage, Anzahl betroffener Doppel-Shortlegs, Kasse vor/nach, Soll des Mitglieds vor/nach, entfernte Snapshots, abgelöste Werfer und verbleibende Mitglieder.
- Ein Speicherfehler lässt den bisherigen Saisonstand unverändert; das Mitglied bleibt erhalten.
- Referenzielle Konsistenz: Nach der Löschung verweisen keine Snapshots oder Werfer mehr auf das gelöschte Mitglied; jedes Ereignis behält seine gültige Werferanzahl.

## 6. Preisänderungen, Neuberechnung, Preis-Beibehaltung und Regel-Löschung

### 6.1 Automatische Neuberechnung bei Preis- oder Bereichsänderung

- Jede Änderung an einem Preis, an einem Wertebereich, an der Kategorie oder am Aktivstatus prüft alle vorhandenen Highlights über alle Spieltage hinweg.
- Es gibt keine Auswahl „Nur zukünftige Highlights ändern“.
- Es gibt keine dauerhaft gespeicherten alten Preise; der Preis wird regulär aus der aktuellen Regel abgeleitet.
- Vergangene Spieltage werden genauso behandelt wie aktuelle.
- Die Neuberechnung erfolgt in ganzzahligen Cent-Beträgen.
- Vor dem Speichern werden die Auswirkungen angezeigt (betroffene Highlights, Spieltage, Preisentwicklung, finanzielle Auswirkung).
- Ohne betroffene Highlights wird direkt gespeichert; es erscheint kein Bestätigungsdialog.

### 6.2 Strategien bei Regeländerungen

- `recalculate` („Alle Highlights aktualisieren“): vollständige Neuberechnung; eine frühere Preis-Beibehaltung wird beendet.
- `retain` („Bisherige Preise beibehalten“): betroffene, noch nicht beibehaltene Highlights halten ihre bisherige Preiszuordnung und ihren bisherigen Preis fest.
- Eine weitere `retain`-Änderung überschreibt einen bereits beibehaltenen Preis nicht.
- Hatte ein betroffenes Highlight bisher keinen gültigen Preis, wird es nach den neuen Regeln zugeordnet, weil es nichts zu beibehalten gibt.
- Wirkungslose Änderungen ohne Auswirkung auf Regel oder Preis gelten nicht als Betroffenheit.
- Die Vorschau verwendet dieselbe Kernlogik wie die spätere Änderung; Summen und Unvollständigkeitsstatus stimmen überein.
- Das Anlegen einer neuen Regel beendet keine bestehende Beibehaltung und ordnet bisher unzugeordnete Highlights zu.

### 6.3 Preis-Beibehaltung

- Ein beibehaltenes Highlight verwendet für Abrechnung und Statistik die Momentaufnahme, auch wenn die ursprüngliche Regel geändert oder gelöscht wurde.
- Ein beibehaltener Preis von 0 Cent ist gültig.
- Ein beibehaltenes Doppel-Shortleg wird vollständig abgerechnet.
- Eine vollständige Neuberechnung entfernt die Beibehaltung.
- Eine Wertänderung am Highlight beendet die Beibehaltung.
- Eine Neuberechnung ohne passende Regel markiert das Highlight als unzugeordnet.
- Die Regelstatistik führt ein beibehaltenes Highlight mit gelöschter Regel aus der Momentaufnahme weiter.

### 6.4 Zuordnung nach einer Änderung

- Hat ein Highlight bereits eine zugeordnete Regel, die noch existiert und deren Bereich den Wert enthält, bleibt diese Regel maßgeblich – auch wenn sie inaktiv ist.
- Andernfalls wird eine aktive Regel derselben Kategorie gesucht, deren Bereich den Wert enthält.
- Gibt es genau eine passende aktive Regel, wird das Highlight dieser Regel zugeordnet.
- Gibt es keine passende aktive Regel, wird `rule_id = NULL` gesetzt („keine gültige Preisregel“).
- Ein Highlight ohne gültige Preisregel hat keinen Preis und erzeugt keinen Beitrag.
- Es wird in den monetären Summen nicht berücksichtigt; die betroffenen Summen werden als unvollständig gekennzeichnet.
- Es zählt in den Highlight-Anzahlen und persönlichen Statistiken.
- Es bleibt bearbeitbar und löschbar.
- Wird später eine passende aktive Regel angelegt oder reaktiviert, wird es bei der nächsten Zuordnung automatisch wieder zugeordnet.
- Es gibt keine manuelle Preiszuweisung.

### 6.5 Preisregel deaktivieren/reaktivieren

- Eine deaktivierte Regel gilt nicht für neue Highlights.
- Bereits vorhandene Highlights, die einer inaktiven Regel zugeordnet sind, behalten diese Zuordnung und ihren Preis.
- Sie dürfen weiterhin bearbeitet werden, sofern die Bearbeitung fachlich sinnvoll möglich ist.
- Bei einer Wertänderung gilt 6.4: Bleibt der neue Wert im Bereich der inaktiven Regel, bleibt diese maßgeblich; andernfalls wird eine aktive Regel gesucht oder das Highlight wird unzugeordnet.
- Eine deaktivierte Regel kann reaktiviert werden, sofern keine Überschneidung entsteht.
- Eine Reaktivierung kann bisher unzugeordnete Highlights wieder zuordnen, ohne eine bestehende Beibehaltung zu überschreiben.
- Sind durch eine Statusänderung ausnahmsweise Highlights tatsächlich betroffen, wird derselbe Strategiedialog angeboten.

### 6.6 Preisregel löschen

- Beim Löschen einer Regel erscheint ein Dialog mit drei Auswahlmöglichkeiten:
  - „Highlights löschen“ (`delete-highlights`)
  - „Highlights neu bewerten“ (`keep-highlights`)
  - „Bisherige Preise beibehalten“ (`keep-prices`)
- Als betroffen gelten alle Highlights, deren Kategorie und konkreter Wert aktuell in den Wertebereich der Regel fallen, unabhängig davon, ob sie bereits als unzugeordnet markiert sind.
- Bei `delete-highlights` werden die betroffenen Highlights und ihre Werferzuordnungen endgültig gelöscht; nicht betroffene Highlights bleiben unverändert.
- Bei `keep-highlights` wird die Regel gelöscht; nur die betroffenen Highlights werden gegen die verbleibenden Regeln neu ausgewertet. Sie werden einer anderen aktiven Regel zugeordnet oder als „keine gültige Preisregel“ markiert. Eine frühere Beibehaltung wird beendet.
- Bei `keep-prices` wird die Regel gelöscht; betroffene Highlights behalten ihre bisherige Preiszuordnung und ihren Preis als Momentaufnahme. Ein Verweis auf die gelöschte Regel wird auf `NULL` gesetzt.
- Die drei Varianten werden auch ohne betroffene Highlights angeboten; ein Hinweis erklärt dann, dass die Auswahl keine Auswirkung hat.
- Löschung und Neu-Zuordnungen werden transaktional gespeichert.

### 6.7 Wertänderung eines einzelnen Highlights

- Wird der konkrete Wert geändert, wird die Preiszuordnung nach 6.4 neu ermittelt; eine bestehende Beibehaltung wird beendet.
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
11. Beibehaltene Preise fließen mit ihrem beibehaltenen Betrag in die Summen ein.

## 8. Profile, Dateien, Migration und endgültiges Löschen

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
- Massen-Neuberechnungen nach Preisänderungen und Mitgliederlöschungen erfolgen transaktional.

### 8.3 Endgültiges Löschen eines Spieltags

- Ein Spieltag ohne Daten kann gelöscht werden.
- Ein Spieltag mit Highlights oder anderen Daten kann nur nach deutlicher Warnung und zusätzlicher Bestätigung gelöscht werden.
- Nach dem Löschen sind der Spieltag, seine Mitglieder-Snapshots, Highlights und Werferzuordnungen endgültig entfernt.
- Es gibt kein Archiv und keine Wiederherstellung.
- Die Löschung ist in der Datenbank tatsächlich erfolgt.
- Summen und Statistiken werden neu berechnet.

### 8.4 Schema-Migration 1 → 2

- Eine echte `.hkc`-Datei mit Schema-Version 1 und einem Doppel-Shortleg wird über den Profilmanager geöffnet.
- Vor der Migration wird eine Sicherungskopie angelegt.
- Nach dem Öffnen ist `PRAGMA user_version = 2` und `app_meta.schema_version = 2`.
- Alle Mitglieder, Preisregeln, Spieltage, Highlights und Werfer-Snapshots sind unverändert erhalten.
- Ein Doppel-Shortleg bleibt ein Ereignis mit zwei Werferpositionen.
- Ein Werfer ohne Mitgliedsbezug und beibehaltene Preisdaten können gespeichert und erneut geladen werden.
- Ein Doppel-Shortleg mit zwei gelöschten Werfern bleibt nach dem erneuten Laden erhalten.
- Die Migration ist transaktional; bei einem Fehler bleibt die Originaldatei unverändert.

## 9. Theme und Darstellung

- Light Mode ist der Standard ohne gespeicherte Auswahl.
- Umschalten zwischen Light und Dark Mode funktioniert in Startansicht und AppShell.
- Die Auswahl wird gespeichert und nach einem simulierten Neustart wiederhergestellt.
- Ungültige gespeicherte Werte fallen auf Light Mode zurück.
- `data-theme` und `color-scheme` werden am Dokumentwurzelelement gesetzt.
- Beide Themes definieren denselben zentralen Token-Satz.
- Seiten, Formulare, Tabellen, Dialoge, Filter, Badges und Statusanzeigen sind in beiden Themes lesbar.
- Die obere Leiste bleibt auf schmalen Ansichten bedienbar; Theme-Umschalter und Speicherstatus werden nicht abgeschnitten.
- Das Theme ist nicht Teil der `.hkc`-Datei.

## 10. PDF-Exporte

1. Gesamtabrechnung der Saison wird erzeugt.
2. Abrechnung eines einzelnen Spieltags wird erzeugt.
3. Mitgliederstatistik wird erzeugt.
4. Saisonübersicht mit allen Highlights wird erzeugt.
5. Mannschaftsname und Saisonbezeichnung sind enthalten.
6. Sollbeträge, Highlight-Anzahlen und Summen stimmen mit der Anwendung überein.
7. Highlights ohne gültige Preisregel werden als solche ausgewiesen; betroffene Summen sind als unvollständig gekennzeichnet.
8. Beibehaltene Preise werden als solche ausgewiesen.
9. Deutsche Betrags- und Datumsformate werden verwendet.
10. Umlaute und Eurozeichen werden korrekt dargestellt.
11. PDFs sind lesbar und druckbar.

## 11. Abnahmekriterien

Version 1.2.0 gilt erst als fertig, wenn:

- alle Kernfunktionen vorhanden sind,
- alle fachlichen Tests bestanden sind,
- keine bekannten kritischen Fehler bei Geldberechnung, Historisierung oder Migration bestehen,
- die Schema-Migration 1 → 2 mit Sicherungskopie und Datenerhalt automatisiert getestet ist,
- die Preis-Beibehaltung und ihre Beendigung durch vollständige Neuberechnung getestet sind,
- alle drei Regel-Löschstrategien getestet sind,
- beide Mitgliederlöschstrategien inklusive historischer Werfer und doppelter Shortlegs getestet sind,
- Light- und Dark-Theme getestet sind,
- die nachträgliche Teamumbenennung inklusive Speichern und Wiederöffnen getestet ist,
- die Mehrfachanlage von Einzel- und Doppel-Highlights getestet ist,
- die Beitragspflicht je Spieltag inklusive Abwahl, Persistenz und Werferauswahl getestet ist,
- die Preisliste bei mehreren Regeln korrekt ausgerichtet ist,
- der Windows-Build im GitHub-Actions-Workflow erfolgreich erstellt wurde,
- der NSIS-Installer als Workflow-Artefakt bereitsteht,
- der Tag-Workflow `v*` die Version prüft und ein GitHub-Release mit Installer erzeugen kann,
- Anwendung auf einem Windows-10/11-System ohne Entwicklungsumgebung startet,
- ein Profil exportiert/kopiert und erneut geöffnet werden kann,
- alle vier PDF-Exporte funktionieren,
- eine verständliche Bedien-/Build-Anleitung vorhanden ist,
- keine Zahlungsverwaltung und kein Änderungsprotokoll implementiert wurden,
- kein Excel-Import implementiert wurde,
- kein Spieltagsstatus „offen“/„abgeschlossen“ implementiert wurde,
- keine unveränderliche Highlight-Preis-Historie implementiert wurde (die vorübergehende Beibehaltung ist zulässig und getestet).

## 12. Klärungsstand

Alle fachlichen Fragen Q-01 bis Q-08 sind geklärt. Es verbleiben keine offenen Tests.

Zusätzliche Tests zur Austrittsoption B:

- Ein Mitglied scheidet nach dem fünften angelegten Spieltag aus. Es bleibt für die Spieltage 1–5 beitragspflichtig und ist an später angelegten Spieltagen nicht mehr beitragspflichtig.
- Für die Austrittsoption B werden keine einzelnen Spiele, Matches oder Legs erfasst; es existiert kein Feld `has_played`.
- Bereits angelegte Spieltage bleiben bei Option B hinsichtlich der Beitragspflicht unverändert.
- Ein archiviertes Mitglied mit Option B wird in künftig angelegten Spieltagen nicht mehr übernommen.
- Ein archiviertes Mitglied mit Option A bleibt auch in künftig angelegten Spieltagen beitragspflichtig.
