# DATA_MODEL – Datenhaltung und Historie

## 1. Grundprinzip

Ein Mannschaftsprofil ist eine eigenständige portable Datenbankdatei (Endung `.hkc`) auf SQLite-Basis.

- Eine `.hkc`-Datei entspricht genau einer Saison.
- Alle fachlichen Datensätze dieser Saison liegen in dieser Datei.
- Es darf keine zweite versteckte Datenbank geben, die zum Öffnen des Profils zwingend benötigt wird.
- Es gibt keine Zahlungsdaten und kein Änderungsprotokoll in Version 1.
- Es gibt keine dauerhafte Preis-Historie. Preise werden aus den aktuell zugeordneten Preisregeln abgeleitet. Eine ausdrücklich gewählte, vorübergehende Preis-Beibehaltung wird als Momentaufnahme am Highlight gespeichert.
- Aktuelles Schema: **Version 2**. Dateien der Schema-Version 1 werden beim Öffnen mit Sicherungskopie migriert.

## 2. Entitäten

Die folgende Struktur beschreibt das implementierte Schema. Erweiterungen müssen die fachlichen Beziehungen, Snapshots und Löschregeln erhalten.

### 2.1 AppMeta

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `application_id` | TEXT, Pflicht | Kennung, dass die Datei eine Highlightkasse-Datei ist |
| `schema_version` | INTEGER, Pflicht | Version des Datenbankschemas (aktuell `2`) |
| `app_version` | TEXT, Pflicht | App-Version, mit der die Datei zuletzt geöffnet/erstellt wurde |
| `created_at` | TEXT (ISO 8601), Pflicht | Erstellungszeitpunkt |

Genau ein Datensatz pro Datei. Zusätzlich setzt SQLite `PRAGMA user_version` auf die Schemaversion.

### 2.2 TeamProfile

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `id` | INTEGER, PK | Profil-ID |
| `profile_name` | TEXT, Pflicht | Mannschafts-/Profilname |
| `season_label` | TEXT, nullable | Saisonbezeichnung, z. B. „2026/27“ |
| `currency` | TEXT, Pflicht, Default `EUR` | In Version 1 ausschließlich EUR |
| `default_double_billing_mode` | TEXT, Pflicht, `exempt_both` oder `half_each`, Default `exempt_both` | Voreinstellung für neu angelegte Spieltage |
| `created_at` | TEXT (ISO 8601), Pflicht | Erstellungszeitpunkt |
| `updated_at` | TEXT (ISO 8601), Pflicht | Letzte Änderung |

Genau ein Profil pro Datei.

### 2.3 Member

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `id` | INTEGER, PK | Eindeutige Mitglieds-ID |
| `display_name` | TEXT, Pflicht | Anzeigename; muss nicht eindeutig sein |
| `status` | TEXT, Pflicht, `active` oder `archived` | Aktiv oder archiviert |
| `archive_option` | TEXT, nullable, `A` oder `B` | A = Beitrag für alles; B = Beitrag bis zum Ausscheiden |
| `created_at` | TEXT (ISO 8601), Pflicht | Anlagezeitpunkt |
| `archived_at` | TEXT (ISO 8601), nullable | Zeitpunkt der Archivierung |
| `reactivated_at` | TEXT (ISO 8601), nullable | Zeitpunkt der letzten Reaktivierung |
| `notes` | TEXT, nullable | Optionale Notiz |

Regeln:

- Mitglieder werden beim Archivieren nicht physisch entfernt.
- Mitglieder können zusätzlich endgültig gelöscht werden. Dabei wird zwischen `delete-highlights` und `keep-highlights` unterschieden (siehe 3.1).
- Mehrere Mitglieder dürfen denselben `display_name` haben.
- Die Identifikation erfolgt ausschließlich über `id`.
- `archive_option` wird beim Archivieren gesetzt und bleibt als historische Angabe erhalten.
- Eine Reaktivierung setzt `status = active` und `reactivated_at`; die Historie bleibt erhalten.
- Es gibt kein allgemeines Feld für Anwesenheit und kein Feld für „mindestens ein Spiel bestritten“.

### 2.4 GameDay

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `id` | INTEGER, PK | Spieltags-ID |
| `position` | INTEGER, Pflicht, eindeutig | Fortlaufende Nummer/Reihenfolge; nachträglich änderbar |
| `name` | TEXT, Pflicht | Spieltagsname; muss nicht eindeutig sein |
| `date` | TEXT (ISO 8601, Datum), nullable | Optionales Datum |
| `opponent` | TEXT, nullable | Optionaler Gegner |
| `venue_type` | TEXT, nullable, `home` oder `away` | Optionaler Spielorttyp |
| `start_time` | TEXT (HH:MM), nullable | Optionale Uhrzeit |
| `note` | TEXT, nullable | Optionale Notiz |
| `double_billing_mode` | TEXT, Pflicht, `exempt_both` oder `half_each` | Abrechnungsoption für Doppel-Shortlegs dieses Spieltags |
| `created_at` | TEXT (ISO 8601), Pflicht | Erstellungszeitpunkt |
| `updated_at` | TEXT (ISO 8601), Pflicht | Letzte Änderung |

Regeln:

- **Es gibt kein Statusfeld „offen“ oder „abgeschlossen“.**
- `position` ist eindeutig und dient ausschließlich der Übersicht.
- `name` ist nicht eindeutig; mehrere Spieltage dürfen denselben Namen haben.
- `double_billing_mode` wird beim Anlegen eines Spieltags aus `TeamProfile.default_double_billing_mode` übernommen.
- Wird die Einstellung eines Spieltags geändert, wird sie zugleich als neue Voreinstellung im Profil gespeichert. Alle bereits erfassten Doppel-Shortlegs dieses Spieltags werden neu berechnet.
- Ein Spieltag kann endgültig gelöscht werden. Die Löschung kaskadiert auf alle zugehörigen Daten.

### 2.5 GameDayMember

Der Beitragspflichten-Snapshot eines Spieltags.

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `game_day_id` | INTEGER, FK auf `GameDay.id`, `ON DELETE CASCADE` | Spieltag |
| `member_id` | INTEGER, FK auf `Member.id` | Mitglied |
| `is_liable` | INTEGER, Pflicht, `0` oder `1` | Beitragspflicht für diesen Spieltag |
| `display_name_snapshot` | TEXT, Pflicht | Damaliger Mitgliedsname |
| `created_at` | TEXT (ISO 8601), Pflicht | Zeitpunkt der Übernahme |

Primärschlüssel: (`game_day_id`, `member_id`).

Regeln:

- Beim Anlegen eines Spieltags werden die zu diesem Zeitpunkt geführten Mitglieder übernommen:
  - aktive Mitglieder mit `is_liable = 1`,
  - archivierte Mitglieder mit Austrittsoption A mit `is_liable = 1`,
  - archivierte Mitglieder mit Austrittsoption B werden nicht mehr übernommen.
- Neu angelegte Mitglieder werden nicht automatisch in bereits angelegte Spieltage aufgenommen.
- Eine spätere Namensänderung aktualisiert `display_name_snapshot` nicht.
- Wird ein Spieltag gelöscht, werden die zugehörigen Snapshot-Zeilen gelöscht.
- Die Beitragspflicht (`is_liable`) eines vorhandenen Snapshot-Eintrags kann in
  der Spieltagsansicht für genau diesen Spieltag geändert werden. Dabei bleiben
  `display_name_snapshot`, `created_at` und alle übrigen Spieltage unverändert;
  es werden keine Snapshot-Zeilen angelegt oder gelöscht.
- Die Archivierung eines Mitglieds und die manuelle Anpassung der
  Beitragspflicht sind ausdrücklich definierte Ausnahmen von der
  Unveränderlichkeit bestehender Spieltage:
  - Option A: `is_liable = 1` für alle bestehenden Spieltage.
  - Option B: keine Änderung der bestehenden Spieltage; das Mitglied wird nur in künftig angelegten Spieltagen nicht mehr übernommen.
- Wird ein Mitglied endgültig gelöscht, werden seine Snapshot-Zeilen entfernt.
- Archivierte Mitglieder erscheinen nicht im Mitglieder-Raster und nicht in der Werferauswahl. Sie können aber in der Abrechnungsliste eines bestehenden Spieltags als beitragspflichtig geführt werden (Option A sowie Option B für Spieltage bis zum Ausscheiden).

### 2.6 HighlightRule

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `id` | INTEGER, PK | Regel-ID |
| `category` | TEXT, Pflicht, `highscore`, `highfinish` oder `shortleg` | Kategorie |
| `range_min` | INTEGER, Pflicht, `>= 0` | Untergrenze |
| `range_max` | INTEGER, Pflicht, `>= range_min` | Obergrenze |
| `price_per_payer_cents` | INTEGER, Pflicht, `>= 0` | Preis pro beitragspflichtigem Mitglied in Cent |
| `active` | INTEGER, Pflicht, `0` oder `1` | Aktiv/inaktiv |
| `created_at` | TEXT (ISO 8601), Pflicht | Erstellungszeitpunkt |
| `updated_at` | TEXT (ISO 8601), Pflicht | Letzte Änderung |

Regeln:

- Innerhalb derselben Kategorie dürfen sich Wertebereiche inklusive Grenzen nicht überschneiden.
- Die Überschneidungsprüfung gilt für alle vorhandenen Regeln einer Kategorie, auch für inaktive.
- 0,00 € ist erlaubt; negative Preise sind nicht erlaubt.
- Deaktivierte Regeln gelten nicht für neue Highlights.
- Bereits vorhandene Highlights, die einer inaktiven Regel zugeordnet sind, behalten diese Zuordnung und ihren Preis.
- Eine Regel kann endgültig gelöscht werden. Die drei Strategien lauten:
  - `delete-highlights`: zugehörige Highlights ebenfalls löschen,
  - `keep-highlights`: zugehörige Highlights behalten und gegen verbleibende Regeln neu bewerten,
  - `keep-prices`: zugehörige Highlights behalten und ihren bisherigen Preis als Momentaufnahme festschreiben.
- Bei `keep-highlights` wird `HighlightEvent.rule_id` neu bestimmt oder auf `NULL` gesetzt; eine frühere Beibehaltung wird beendet.
- Bei `keep-prices` wird `HighlightEvent.rule_id` auf `NULL` gesetzt, sofern er auf die gelöschte Regel verwies; die `retained_*`-Felder bleiben gültig.

### 2.7 HighlightEvent

Ein einzelnes Highlight-Ereignis.

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `id` | INTEGER, PK | Ereignis-ID |
| `game_day_id` | INTEGER, FK auf `GameDay.id`, `ON DELETE CASCADE` | Spieltag |
| `category` | TEXT, Pflicht, `highscore`, `highfinish` oder `shortleg` | Kategorie |
| `numeric_value` | INTEGER, Pflicht, `>= 0` | Konkreter Wert (Score oder Dartanzahl) |
| `rule_id` | INTEGER, FK auf `HighlightRule.id`, nullable, `ON DELETE SET NULL` | Aktuell zugeordnete Regel; `NULL` = keine gültige Preisregel |
| `retained_price_per_payer_cents` | INTEGER, nullable, `>= 0` | Vorübergehend beibehaltener Preis pro Kopf in Cent |
| `retained_rule_id` | INTEGER, nullable, bewusst ohne Fremdschlüssel | Bisherige Regel-ID der Momentaufnahme; darf auf eine gelöschte Regel verweisen |
| `retained_range_min` | INTEGER, nullable | Bisherige Untergrenze der Momentaufnahme |
| `retained_range_max` | INTEGER, nullable | Bisherige Obergrenze der Momentaufnahme |
| `retained_category` | TEXT, nullable, `highscore`, `highfinish` oder `shortleg` | Bisherige Kategorie der Momentaufnahme |
| `retained_at` | TEXT (ISO 8601), nullable | Zeitpunkt der Beibehaltung |
| `event_type` | TEXT, Pflicht, `single` oder `double` | Einzel- oder Doppel-Shortleg |
| `created_at` | TEXT (ISO 8601), Pflicht | Erfassungszeitpunkt |
| `updated_at` | TEXT (ISO 8601), Pflicht | Letzte Änderung |

Constraints und Regeln:

- `event_type = 'double'` ist nur bei `category = 'shortleg'` erlaubt.
- `numeric_value` ist der konkrete Wert; es gibt keine halben Anzahlen.
- Regulär wird kein Preis festgeschrieben. Der Preis wird bei jeder Auswertung aus der aktuell zugeordneten Regel abgeleitet.
- Die `retained_*`-Felder sind eine ausdrücklich benannte, vorübergehende Ausnahme. Sie werden nur gesetzt, wenn der Benutzer bei einer Regeländerung „Bisherige Preise beibehalten“ wählt.
- Ein beibehaltener Preis hat Vorrang vor dem aktuellen Regelbestand und bleibt auch nach dem Löschen der ursprünglichen Regel gültig.
- Eine vollständige Neuberechnung („Alle Highlights aktualisieren“, „Highlights neu bewerten“) sowie eine Wertänderung entfernen die `retained_*`-Felder.
- `rule_id = NULL` ohne beibehaltenen Preis bedeutet „keine gültige Preisregel“. Das Ereignis hat keinen Preis und erzeugt keinen Beitrag.
- Die Abrechnungsoption für Doppel-Shortlegs wird ausschließlich am Spieltag (`GameDay.double_billing_mode`) gespeichert und gilt für alle Doppel-Shortlegs dieses Spieltags. Sie wird nicht pro Ereignis gespeichert; einzelne Doppel-Shortlegs können nicht abweichen.
- Wird der Spieltag gelöscht, wird das Ereignis kaskadierend gelöscht.

### 2.8 HighlightEventThrower

Zuordnung der Werfer zu einem Ereignis.

| Feld | Typ / Constraint | Bedeutung |
|---|---|---|
| `highlight_event_id` | INTEGER, FK auf `HighlightEvent.id`, `ON DELETE CASCADE` | Ereignis |
| `member_id` | INTEGER, FK auf `Member.id`, **nullable** | Mitglied; `NULL` bei historischem Werfer nach Mitgliedslöschung |
| `thrower_order` | INTEGER, Pflicht, `1` oder `2` | Werferposition |
| `display_name_snapshot` | TEXT, Pflicht | Historischer Anzeigename des Werfers |

Primärschlüssel: (`highlight_event_id`, `thrower_order`).
Eindeutig: (`highlight_event_id`, `member_id`). SQLite behandelt mehrere `NULL`-Werte als unterschiedlich; dadurch können auch beide Werfer eines Doppel-Shortlegs historisch (`NULL`) sein.

Regeln:

- Highscore: genau ein Werfer.
- Highfinish: genau ein Werfer.
- Shortleg Einzel: genau ein Werfer.
- Shortleg Doppel: genau zwei verschiedene Werfer.
- Ein Doppel-Shortleg ist ein `HighlightEvent` mit zwei verknüpften Werfern, nicht zwei `HighlightEvent`-Zeilen.
- Für Mitglieder, die im Beitragspflichten-Snapshot des Spieltags enthalten sind, wird `display_name_snapshot` aus `GameDayMember.display_name_snapshot` übernommen.
- Für Mitglieder, die erst nach dem Anlegen des Spieltags angelegt und als Werfer ausgewählt werden, wird der Name zum Zeitpunkt der Auswahl gespeichert.
- Spätere Namensänderungen verändern `display_name_snapshot` nicht.
- Archivierte Mitglieder können nicht als Werfer ausgewählt werden.
- Wird ein Mitglied mit `keep-highlights` gelöscht, bleibt die Werferzeile mit `member_id = NULL` und unverändertem `display_name_snapshot` erhalten.
- Wird ein Mitglied mit `delete-highlights` gelöscht, werden alle betroffenen Ereignisse samt Werferzeilen gelöscht.
- Wird der Spieltag gelöscht, werden die Werferzuordnungen kaskadierend gelöscht.

### 2.9 Nicht vorhandene Entitäten

Folgende Entitäten sind in Version 1 ausdrücklich **nicht** vorhanden:

- `Payment` / Zahlungsvorgänge
- `AuditLog` / Änderungsprotokoll
- `HighlightRuleVersion` / separate Regelversions-Tabelle
- Preis-Snapshot-Tabelle oder unveränderliche Highlight-Preis-Historie
- Spieltagsstatus „offen“/„abgeschlossen“

Die Historie wird über die Snapshots in `GameDayMember` und `HighlightEventThrower` abgebildet. Die `retained_*`-Spalten in `HighlightEvent` sind keine unveränderliche Historie, sondern eine vorübergehende Momentaufnahme. Ein separates Änderungsprotokoll ist nicht vorgesehen.

## 3. Beziehungen

```text
TeamProfile 1 ── n Member
TeamProfile 1 ── n GameDay
TeamProfile 1 ── n HighlightRule
GameDay 1 ── n GameDayMember
GameDay 1 ── n HighlightEvent
HighlightEvent 1 ── n HighlightEventThrower   (n = 1 oder 2)
HighlightRule 1 ── n HighlightEvent            (rule_id nullable, ON DELETE SET NULL)
Member 1 ── n GameDayMember
Member 1 ── n HighlightEventThrower            (member_id nullable)
```

### 3.1 Löschregeln

| Löschvorgang | Verhalten |
|---|---|
| Spieltag löschen | `GameDay` wird gelöscht. `GameDayMember`, `HighlightEvent` und über diese `HighlightEventThrower` werden kaskadierend gelöscht. Endgültig, kein Archiv. |
| Highlight löschen | `HighlightEvent` und `HighlightEventThrower` werden gelöscht. Berechnungen und Statistiken werden neu abgeleitet. |
| Preisregel löschen – Highlights ebenfalls löschen | Die zugehörigen `HighlightEvent`- und `HighlightEventThrower`-Datensätze werden gelöscht; nicht betroffene Highlights bleiben unverändert. |
| Preisregel löschen – Highlights neu bewerten | `HighlightRule` wird gelöscht. Betroffene Highlights werden gegen die verbleibenden Regeln neu ausgewertet; `rule_id` wird neu gesetzt oder `NULL`. Eine frühere Beibehaltung wird beendet. |
| Preisregel löschen – bisherige Preise beibehalten | `HighlightRule` wird gelöscht. Betroffene Highlights behalten ihre `retained_*`-Momentaufnahme; ein Verweis auf die gelöschte Regel wird auf `NULL` gesetzt. |
| Mitglied archivieren | Kein physisches Löschen. `status = archived`, `archive_option`, `archived_at` werden gesetzt. Bei Option A wird `GameDayMember.is_liable` für bestehende Spieltage auf `1` gesetzt; bei Option B bleiben bestehende Spieltage unverändert und das Mitglied wird in künftigen Spieltagen nicht mehr übernommen. Historische Referenzen bleiben. |
| Beitragspflicht je Spieltag ändern | Ausschließlich `GameDayMember.is_liable` des Ziel-Snapshots wird gesetzt. `display_name_snapshot`, `created_at`, andere Snapshots und andere Spieltage bleiben unverändert. Es werden keine Snapshot-Zeilen angelegt oder gelöscht. |
| Mitglied reaktivieren | `status = active`, `reactivated_at` wird gesetzt. Bestehende Spieltage bleiben unverändert; neue Spieltage nehmen das Mitglied wieder auf. |
| Mitglied löschen – Highlights ebenfalls löschen (`delete-highlights`) | `Member` und `GameDayMember`-Zeilen werden gelöscht. Alle Highlights, an denen das Mitglied als Werfer beteiligt ist, werden samt Werferzeilen gelöscht. Doppel-Shortlegs werden als ganzes Ereignis entfernt. |
| Mitglied löschen – Highlights behalten (`keep-highlights`) | `Member` und `GameDayMember`-Zeilen werden gelöscht. `HighlightEventThrower.member_id` betroffener Werfer wird `NULL`; `display_name_snapshot` bleibt erhalten. Highlights und Doppel-Shortlegs bleiben vollständig bestehen. |

## 4. Berechnungen

Berechnungen liegen in einer zentralen Domain-/Service-Schicht und werden durch Unit-Tests abgesichert. Es gibt keine Abrechnungslogik in React-Komponenten und keine gespeicherten individuellen Beitragswerte.

Berechnungsergebnisse:

- Beitrag jedes Mitglieds pro Highlight,
- Soll je Mitglied und Spieltag,
- Soll je Spieltag insgesamt,
- Saison-Soll je Mitglied,
- Saison-Gesamtbetrag,
- Aufschlüsselung nach Spieltag und Highlight-Art,
- Highlight-Anzahlen (gesamt und persönlich),
- Anzahl und Liste der Highlights ohne gültige Preisregel.

Geld immer als Integer-Cent. Für Doppel-Shortleg-Option B gilt: jeder beitragspflichtige Werfer zahlt `ceil(p / 2)`; die Summe kann bei ungeradem `p` um 1 Cent über dem mathematischen Halbierungswert liegen.

Historische Werfer ohne Mitgliedsbezug werden bei der persönlichen Zuordnung übersprungen. Ihre Highlights bleiben in Gesamtzahlen, Kategorie-/Regelstatistiken, Spieltagsübersichten und Beitragssummen enthalten.

### 4.1 Preiszuordnung

1. Regulär wird der Preis eines Highlights nicht gespeichert, sondern aus `rule_id` und der aktuellen Regel abgeleitet.
2. Liegt eine beibehaltene Preiszuordnung vor, hat diese Vorrang vor dem aktuellen Regelbestand.
3. Bei einer vollständigen Neuberechnung werden alle Highlights neu ausgewertet und eine Beibehaltung entfernt.
4. Ein Highlight behält seine zugeordnete Regel, solange diese existiert und ihr Wertebereich den konkreten Wert enthält – auch wenn die Regel inaktiv ist.
5. Andernfalls wird eine aktive Regel derselben Kategorie gesucht, deren Wertebereich den Wert enthält.
6. Gibt es keine passende aktive Regel, wird `rule_id = NULL` gesetzt („keine gültige Preisregel“).
7. Für neue Highlights werden ausschließlich aktive Regeln berücksichtigt.
8. Es gibt keine manuelle Preiszuweisung.

### 4.2 Unzugeordnete Highlights

- `rule_id = NULL` und kein beibehaltener Preis.
- Kein Preis, kein Beitrag.
- Nicht in monetären Summen; betroffene Summen werden als unvollständig gekennzeichnet.
- In Highlight-Anzahlen und persönlichen Statistiken enthalten.
- Bearbeitbar und löschbar.
- Werden automatisch wieder zugeordnet, wenn eine passende aktive Regel angelegt oder reaktiviert wird.

## 5. Snapshot-Regeln

1. Ein Highlight speichert regulär **keinen** Preis und keine Regelgrenze. Es speichert nur die aktuell zugeordnete `rule_id`.
2. Eine vorübergehende Preis-Beibehaltung wird in den `retained_*`-Feldern gespeichert. Sie ist keine dauerhafte Historie und wird bei einer vollständigen Neuberechnung entfernt.
3. Änderungen an der Preisliste verändern die Preise bestehender Highlights automatisch, sofern keine Beibehaltung gewählt wurde.
4. Es gibt keine Option „nur zukünftige Highlights ändern“.
5. Spieltag-Mitglieder-Snapshots halten fest, wer für diesen Spieltag beitragspflichtig war und welcher Name damals galt.
6. Eine spätere Archivierung mit Austrittsoption A passt die Beitragspflicht in bestehenden Spieltagen gemäß den Regeln in `BUSINESS_RULES.md` an. Bei Austrittsoption B bleiben bestehende Spieltage unverändert. Unabhängig davon kann die Beitragspflicht eines vorhandenen Snapshot-Eintrags in der Spieltagsansicht für genau diesen Spieltag geändert werden; Name und Zeitpunkt des Snapshots bleiben dabei unverändert.
7. Eine spätere Namensänderung verändert vergangene Spieltage nicht.
8. Ein endgültig gelöschter Spieltag entfernt seine Snapshots und Highlights. Das ist die ausdrücklich gewünschte Ausnahme von der Historienbewahrung.
9. Eine endgültige Mitgliedslöschung entfernt die Person; bei `keep-highlights` bleiben Highlight- und Werfer-Snapshots mit historischem Namen erhalten.
10. Die Abrechnungsoption für Doppel-Shortlegs wird am Spieltag gespeichert und gilt für alle Doppel-Shortlegs dieses Spieltags; sie wird nicht pro Ereignis eingefroren.

## 6. Schema-Migration V1 → V2

Die Migration ist Bestandteil des Persistenzkerns und wird beim Öffnen einer Datei mit `PRAGMA user_version = 1` ausgeführt.

1. Vor der Migration wird eine Sicherungskopie der `.hkc`-Datei angelegt.
2. `highlight_event` erhält die Spalten `retained_price_per_payer_cents`, `retained_rule_id`, `retained_range_min`, `retained_range_max`, `retained_category` und `retained_at`.
3. `highlight_event_thrower` wird über `create → copy → drop → rename` neu aufgebaut, damit `member_id` optional wird. Der Index `idx_highlight_event_thrower_member` wird neu angelegt.
4. Alle bestehenden Daten, insbesondere Mitglieder, Spieltage, Preisregeln, Highlights und Werfer-Snapshots, bleiben erhalten.
5. Nach erfolgreicher Migration wird `PRAGMA user_version = 2` gesetzt und `app_meta.schema_version` aktualisiert.
6. Die Migration ist transaktional. Bei einem Fehler bleibt die Originaldatei unverändert nutzbar.
7. Neue Profile werden direkt mit Schema-Version 2 angelegt.

## 7. Portabilität und Dateisicherheit

- SQLite-Datei mit Schema-Version und `application_id`.
- Transaktionen bei Änderungen, die mehrere Datensätze betreffen.
- Integritätsprüfung beim Öffnen.
- Backup vor Schema-Migration.
- Atomisches Speichern bzw. sichere Transaktionen.
- Verständliche Fehlermeldung bei gesperrter oder beschädigter Datei.
- Keine automatische Überschreibung einer anderen Mannschaftsdatei.
- Optional „Sicherungskopie erstellen“ vor riskanten Änderungen.
- Keine WAL-Sidecar-Dateien als Pflichtbestandteil; die Datei muss als einzelne portable Datei kopierbar bleiben.
- Massen-Neuberechnungen nach Preisänderungen müssen transaktional erfolgen.

## 8. Gleichzeitige Nutzung

Version 1 unterstützt keine gleichzeitige Bearbeitung derselben `.hkc`-Datei auf mehreren Rechnern. Es ist immer nur eine Saison gleichzeitig geöffnet. Die Anwendung soll beim Öffnen bzw. Speichern verständlich auf Dateisperren oder Konflikte reagieren.

Dateien sollen nicht gleichzeitig über Netzlaufwerk/Cloudordner auf mehreren Rechnern bearbeitet werden. Für den Austausch Datei schließen, kopieren/versenden und auf dem anderen Gerät öffnen.

## 9. Klärungsstand

Alle fachlichen Fragen Q-01 bis Q-08 sind geklärt. Es verbleiben keine offenen Modellfragen.
