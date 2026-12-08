# Arbeitsprotokoll Highlightkasse 1.1.0

Stand: 2026-12-08  
Branch: `main`  
Arbeitsverzeichnis: `~/Schreibtisch/highlightkasse`

Kein Push, kein Tag, kein Versionssprung. Die Version bleibt bis zur
Freigabe der Abschlussarbeiten bei `1.0.0`.

## Arbeitspakete

| WP | Inhalt | Status |
| --- | --- | --- |
| WP1 | Persistenz-Schema V2 (optionale Werfer, beibehaltene Preise) | abgeschlossen |
| WP2 | Domain: Preis-Beibehaltung | abgeschlossen |
| WP3 | Regeländerungen mit Strategie | abgeschlossen |
| WP4 | Mitgliederlöschung mit ausdrücklicher Auswahl | abgeschlossen |
| WP5 | Anwendung/Gateways | abgeschlossen |
| WP6 | Preislisten-UI | abgeschlossen |
| WP7 | Mitglieder-UI | abgeschlossen |
| WP8 | Spieltags-UI | abgeschlossen |
| WP9 | Start-Untertitel „Premium App“ | abgeschlossen |
| WP10 | Zentrales Theme-System | abgeschlossen |
| WP11 | Zurückhaltendes Design | abgeschlossen |
| WP12 | Dokumentation und Abschlussprüfung | abgeschlossen |

## WP1 – Persistenz-Schema V2

### Ziel

- Bestehende `.hkc`-Dateien der Schema-Version 1 verlustfrei auf Version 2
  migrieren.
- Historische Werfernamen und Doppel-Shortlegs auch nach dem Löschen eines
  Mitglieds vollständig erhalten.
- Die zum Erfassungszeitpunkt gültige Preiszuordnung und den Preis in Cent
  dauerhaft am Highlight sichern, unabhängig von der ursprünglichen Regel.

### Schemaänderungen

- `CURRENT_SCHEMA_VERSION` auf `2` erhöht; `MIGRATIONS` enthält
  `(1, MIGRATION_V1)` und `(2, MIGRATION_V2)`.
- `highlight_event_thrower.member_id` ist optional. Die Tabelle wird über
  `create → copy → drop → rename` neu aufgebaut; der Index
  `idx_highlight_event_thrower_member` wird neu angelegt.
- Neue Spalten auf `highlight_event`:
  - `retained_price_per_payer_cents`
  - `retained_rule_id` (bewusst ohne Fremdschlüssel)
  - `retained_range_min`
  - `retained_range_max`
  - `retained_category`
  - `retained_at`
- `PRAGMA user_version = 2`; `app_meta.schema_version` wird weiterhin durch
  die bestehende Migrationsroutine gesetzt. Vor der Migration wird wie bisher
  eine Sicherungskopie angelegt.

### Modell und Repository

- `Thrower.member_id` ist jetzt `Option<i64>`.
- `HighlightEvent` enthält die sechs `retained_*`-Felder als optionale Werte.
- `validate_season` akzeptiert Werfer ohne Mitgliedsbezug und erlaubt mehrere
  solche Werfer (z. B. beide Werfer eines Doppel-Shortlegs). Der historische
  `display_name_snapshot` bleibt Pflicht.
- `load_season`/`replace_season` lesen und schreiben die neuen Spalten und
  erhalten `NULL`-Mitgliedsbezüge.

### Tests

- `migration_from_v1_preserves_data_and_allows_detached_throwers_and_retained_prices`
  legt eine echte Schema-1-Datei mit Doppel-Shortleg an, öffnet sie über den
  `ProfileManager`, prüft die Migration auf Version 2 samt Sicherungskopie und
  speichert anschließend einen Werfer ohne Mitgliedsbezug sowie beibehaltene
  Preisdaten. Auch ein Doppel-Shortleg mit zwei gelöschten Werfern bleibt
  erhalten.
- `schema_has_no_payment_audit_status_or_price_snapshot_structures` erlaubt
  ausschließlich die bewusst benannten `retained_*`-Preisfelder und prüft die
  optionale `member_id`.
- `backup_is_created_before_a_schema_migration` wurde an die aktuelle
  Schema-Version angepasst.

### Ausgeführte Prüfungen

- `cargo test -p highlightkasse-persistence`  
  Ergebnis: 8 Unit-Tests und 14 Integrationstests bestanden.
- `cargo fmt` (persistence-core) ausgeführt.
- `npm test`  
  Ergebnis: 27 Testdateien, 202 Tests bestanden (unverändertes
  Frontend-Verhalten).

### Offene Punkte / bewusste Abgrenzung

- UI sowie die Strategie-Orchestrierung werden erst in WP3–WP8 angepasst.
- Die Strategie `keep-prices` beim Löschen von Regeln sowie die
  Mitgliederlöschungs-Dialoge folgen in WP3/WP4.
- Ein vollständiger Tauri-`cargo check` ist auf diesem System wegen fehlender
  GUI-Systembibliotheken (u. a. `glib-2.0`) nicht möglich. Maßgeblich bleibt
  der Windows-Build über GitHub Actions.

## WP2 – Domain-Kern Preis-Beibehaltung

### Ziel

- Ein Highlight kann seine bisherige Preiszuordnung und seinen bisherigen
  Preis in Cent vorübergehend behalten.
- Die Beibehaltung ist keine unveränderliche Historie, sondern wird bei einer
  vollständigen Neuberechnung wieder beendet.
- Abrechnung und Statistik berücksichtigen beibehaltene Highlights
  vollständig – auch wenn die ursprüngliche Regel gelöscht wurde.

### Umsetzung

- `HighlightEvent` in `src/domain/types.ts` um die optionalen Felder
  `retainedPricePerPayerCents`, `retainedRuleId`, `retainedRangeMin`,
  `retainedRangeMax`, `retainedCategory` und `retainedAt` erweitert.
- Neues Modul `src/domain/retention.ts` mit:
  - `hasRetainedPrice`
  - `effectiveRuleId`
  - `resolveHighlightPrice`
  - `retainHighlightPrice`
  - `retainHighlightPrices`
  - `clearRetainedPrice`
- `resolveHighlightPrice` bevorzugt die beibehaltene Zuordnung und greift
  erst danach auf den aktuellen Regelbestand zurück. Eine gelöschte Regel
  beeinträchtigt beibehaltene Highlights daher nicht.
- `retainHighlightPrice` hält den effektiv gültigen Preis fest. Eine bereits
  beibehaltene Zuordnung bleibt bei einer weiteren Änderung unverändert.
- `recalculateHighlights` entfernt zuerst alle `retained*`-Felder und wertet
  anschließend vollständig gegen die aktuellen Regeln neu aus.
- `updateHighlightValue` beendet die Beibehaltung, weil der geänderte Wert
  nicht mehr zur bisherigen Zuordnung gehört.
- `calculateEventBilling` und die Saisonabrechnung verwenden die aufgelöste
  Preiszuordnung. `EventBilling.retained` kennzeichnet beibehaltene Preise.
- `calculateHighlightStatistics`, `calculateMemberStatistics` und
  `calculateRuleStatistics` verwenden die effektive Regelzuordnung.
  Für beibehaltene Highlights mit gelöschter Regel erzeugt die Regelstatistik
  eine Zeile aus der Momentaufnahme, damit die Statistik vollständig bleibt.

### Tests

- Neun neue Tests in `src/domain/__tests__/retention.test.ts`:
  - Beibehaltung trotz geänderter Regel
  - Gültigkeit nach gelöschter Regel
  - vollständige Berücksichtigung in Highlight- und Regelstatistik
  - erneute Beibehaltung überschreibt den bisherigen Preis nicht
  - beibehaltener Preis 0 Cent bleibt gültig
  - beibehaltenes Doppel-Shortleg wird vollständig abgerechnet
  - vollständige Neuberechnung beendet die Beibehaltung
  - Neuberechnung ohne passende Regel markiert das Highlight als unzugeordnet
  - Wertänderung beendet die Beibehaltung und wertet neu aus

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 28 Testdateien, 211 Tests bestanden.

### Offene Punkte / bewusste Abgrenzung

- Die Auswahl „Alle Highlights aktualisieren“ vs. „Bisherige Preise
  beibehalten“ sowie die Regel-Löschstrategie `keep-prices` wurden in WP3 im
  Domain-Kern und in den Vorschauen umgesetzt. Die UI folgt in WP6.
- UI, PDF-Darstellung beibehaltener Preise und Mitgliederlöschung folgen in
  WP4–WP8.

## WP3 – Regeländerungen mit Strategie (Domain + Vorschau)

### Ziel

- Jede Änderung an einer bestehenden Preisregel erkennt, ob vorhandene
  Highlights tatsächlich betroffen sind.
- Ohne betroffene Highlights ist keine Beibehaltungsentscheidung nötig.
- Bei betroffenen Highlights stehen `recalculate` und `retain` zur Verfügung.
- Regel-Löschungen unterstützen `delete-highlights`, `keep-highlights` und
  `keep-prices`.
- Neue Preisregeln beenden keine bestehende Preis-Beibehaltung.
- Vorschauen verwenden dieselbe Kernlogik wie die spätere Änderung.

### Umsetzung

- `src/domain/priceRules.ts` um die Strategietypen und Kernfunktionen
  erweitert:
  - `RuleChangeStrategy = "recalculate" | "retain"`
  - `RuleChangeResult`
  - `applyPriceRuleUpdate`
  - `applyPriceRuleActivation`
  - `recalculateNonRetainedHighlights`
- Die Betroffenheit wird anhand der tatsächlichen Auswirkung ermittelt:
  effektive Regel und effektiver Preis vor der Änderung werden mit dem
  Ergebnis einer vollständigen Neuberechnung nach der Änderung verglichen.
  Reine Änderungen ohne Auswirkung auf Regel oder Preis gelten nicht als
  Betroffenheit.
- Ohne betroffene Highlights bleiben alle Highlights unverändert. Damit ist
  keine Beibehaltungsentscheidung erforderlich und eine bestehende
  Beibehaltung wird nicht unnötig beendet.
- `recalculate` rechnet bei betroffenen Highlights alle Highlights neu,
  einschließlich zuvor beibehaltener. `retain` hält für betroffene,
  nicht bereits beibehaltene Highlights die bisherige Preiszuordnung und den
  bisherigen Preis fest. Bereits beibehaltene Preise werden nicht
  überschrieben. Hatte ein betroffenes Highlight bisher keinen gültigen Preis,
  wird es nach den neuen Regeln zugeordnet.
- `addPriceRule` verwendet `recalculateNonRetainedHighlights` und beendet
  dadurch keine bestehende Preis-Beibehaltung. Bisher unzugeordnete Highlights
  werden weiterhin der neuen Regel zugeordnet.
- `applyRuleDeletion` unterstützt jetzt drei Strategien:
  - `delete-highlights`: betroffene Highlights und Regel löschen; nicht
    betroffene Highlights bleiben unverändert.
  - `keep-highlights`: Regel löschen und nur betroffene Highlights gegen die
    verbleibenden Regeln neu bewerten; nicht betroffene Highlights bleiben
    unverändert.
  - `keep-prices`: Regel löschen und für betroffene Highlights die bisherige
    Preiszuordnung und den bisherigen Preis festschreiben. Ein Verweis auf die
    gelöschte Regel wird am Highlight auf `null` gesetzt; die Momentaufnahme
    bleibt gültig.
- `src/domain/season.ts` reicht die Strategie durch:
  - `updatePriceRule(..., strategy?)`
  - `setPriceRuleActive(..., strategy?)`
  - `deletePriceRule(..., strategy)`
- `src/domain/preview.ts` nutzt für `previewPriceRuleUpdate`,
  `previewPriceRuleDeletion` und die neue `previewPriceRuleActivation`
  dieselben Kernfunktionen. Dadurch stimmen betroffene Highlights,
  Spieltage, Summen und Unvollständigkeit exakt mit der späteren Änderung
  überein.
- Neue Typen und Funktionen werden über `src/domain/index.ts` exportiert.

### Tests

- Neue Datei `src/domain/__tests__/ruleChangeStrategy.test.ts` mit 29 Tests:
  - `recalculate` beendet Beibehaltung und rechnet alle Highlights neu
  - `retain` hält den bisherigen Preis betroffener Highlights fest
  - weitere `retain`-Änderungen überschreiben einen beibehaltenen Preis nicht
  - Bereichsverkleinerung mit `retain` und `recalculate`
  - Bereichserweiterung ordnet bisher unzugeordnete Highlights zu
  - Kategorieänderung mit `retain`
  - keine Betroffenheit bei wirkungslosen Änderungen
  - Deaktivierung ohne Beibehaltungsentscheidung
  - Aktivierung mit `retain`
  - alle drei Löschstrategien inklusive nicht betroffener beibehaltener
    Highlights
  - gelöschte Regeln in der Regelstatistik
  - neue Regeln beenden keine Beibehaltung und ordnen Unzugeordnete zu
  - Vorschauen für Preis-, Bereichs-, Aktivierungs- und Löschänderungen
  - Übereinstimmung von `recalculate` mit einer vollständigen Neuberechnung

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 29 Testdateien, 240 Tests bestanden.

### Offene Punkte / bewusste Abgrenzung

- Keine UI-Änderungen in WP3. Die Auswahl der Strategie in der Preislisten-UI
  folgt in WP6.
- Die Persistenz- und Gateway-Anbindung der Strategie `keep-prices` folgt in
  WP5.
- Mitgliederlöschung mit ausdrücklicher Auswahl folgt in WP4.

## WP4 – Mitgliederlöschung (Domain + Vorschau)

### Ziel

- Mitglieder können endgültig gelöscht werden; es gibt genau zwei Varianten:
  - `delete-highlights`: Mitglied und sämtliche zugehörigen Highlights löschen.
  - `keep-highlights`: Mitglied löschen, sämtliche zugehörigen Highlights
    behalten.
- Historische Werfernamen, Doppel-Shortlegs und die zugehörigen Statistiken
  bleiben bei `keep-highlights` vollständig erhalten.
- Das gelöschte Mitglied hat anschließend keine Beitragspflicht mehr; die
  verbleibenden Mitglieder werden aus den verbleibenden Daten neu berechnet.
- Eine Vorschau zeigt vor der endgültigen Löschung die Auswirkungen beider
  Varianten.

### Umsetzung

- `Thrower.memberId` in `src/domain/types.ts` ist jetzt `number | null`.
  Historische Werfer behalten ihren `displayNameSnapshot` und verlieren nur den
  Mitgliedsbezug.
- Neues Modul `src/domain/memberDeletion.ts`:
  - `MemberDeletionStrategy = "delete-highlights" | "keep-highlights"`
  - `MemberDeletionResult` mit dem vollständigen neuen Saisonstand,
    betroffenen/gelöschten Highlight-IDs, betroffenen Spieltagen, entfernten
    Snapshots und abgelösten Werfern.
  - `applyMemberDeletion(season, memberId, strategy)` als reine, atomare
    Kernfunktion.
  - `deleteMember(...)` als Fassadenfunktion, die direkt den neuen Saisonstand
    liefert.
- Beide Varianten entfernen die `gameDayMember`-Snapshots des Mitglieds und
  damit dessen Beitragspflicht. Die Beitragsberechnung leitet die Sollbeträge
  der verbleibenden Mitglieder anschließend vollständig aus den verbleibenden
  Snapshots und Highlights ab.
- `keep-highlights`:
  - Alle Highlights bleiben erhalten.
  - Betroffene Werfer erhalten `memberId = null`; der historische
    `displayNameSnapshot` bleibt unverändert. Ist kein Snapshot-Name vorhanden,
    wird der bisherige Mitgliedsname als Fallback verwendet.
  - Ein Doppel-Shortleg bleibt als ein Ereignis mit beiden Werferpositionen
    bestehen, auch wenn einer oder beide Werfer gelöscht wurden.
  - Das gelöschte Mitglied ist nicht mehr in `season.members` enthalten und
    kann daher nicht mehr als aktives Mitglied ausgewählt werden.
- `delete-highlights`:
  - Jedes Highlight, an dem das Mitglied als Werfer beteiligt ist, wird
    vollständig entfernt.
  - Ein Doppel-Shortleg wird als ganzes Ereignis gelöscht, damit keine
    verwaisten oder unvollständigen Ereignisse entstehen.
  - Nicht betroffene Highlights bleiben unverändert.
- `src/domain/preview.ts` enthält `previewMemberDeletion(...)` mit:
  - betroffenen und gelöschten Highlight-IDs,
  - betroffenen Spieltagen,
  - Summen und Deltas vor/nach der Löschung,
  - Soll des Mitglieds vor/nach der Löschung,
  - Unvollständigkeitsstatus vor/nach der Löschung,
  - Anzahl entfernter Snapshots und abgelöster Werfer.
  Die Vorschau verwendet dieselbe Kernfunktion wie die spätere Löschung.
- `src/domain/statistics.ts` und `src/domain/overview.ts` überspringen
  historische Werfer ohne Mitgliedsbezug bei der persönlichen Zuordnung. Die
  Highlights bleiben weiterhin in Gesamtzahlen, Kategorie-/Regelstatistiken,
  Spieltagsübersichten und Beitragssummen enthalten.
- `src/domain/billing.ts` toleriert `null`-Werfer; beitragspflichtige
  verbleibende Mitglieder zahlen für ein historisches Ereignis wie für ein
  Ereignis ohne aktiven Werferbezug.
- `src/domain/season.ts` exportiert die Fassade `deleteMember(...)`.
  `src/domain/index.ts` exportiert die neuen Typen und Funktionen.
- In `GameDaysPage.tsx` wurde nur eine Typabsicherung für historische Werfer
  ergänzt; das UI-Verhalten bleibt unverändert. Die eigentliche
  Löschdialog-Oberfläche folgt in WP7.

### Tests

- Neue Datei `src/domain/__tests__/memberDeletion.test.ts` mit 11 Tests:
  - `keep-highlights` entfernt Mitglied und Snapshots, behält Highlights und
    historische Namen.
  - Highlights bleiben in Gesamtstatistik, persönlicher Statistik der
    verbleibenden Werfer und Spieltagsübersicht enthalten.
  - Doppel-Shortleg bleibt nach Löschung beider Werfer als ein Ereignis
    erhalten; die verbleibenden Mitglieder werden korrekt berechnet.
  - Gelöschter Werfer kann nicht mehr als aktives Mitglied ausgewählt werden.
  - `delete-highlights` löscht betroffene Einzel- und Doppel-Highlights
    vollständig.
  - Ein Doppel-Shortleg wird als ganzes Ereignis ohne verwaiste Werfer
    gelöscht.
  - Vorschau beider Varianten inklusive Summen, Deltas, betroffener Spieltage
    und Übereinstimmung mit der tatsächlichen Löschung.
  - Unvollständige Summen vor/nach der Löschung.
  - Wertänderung und Preis-Neuberechnung erhalten historische Werfer und
    verursachen keinen Datenverlust.
  - Abweichende historische Snapshot-Namen bleiben erhalten.
  - Referenzielle Konsistenz: keine Snapshots oder Werfer verweisen auf
    gelöschte Mitglieder; jedes Ereignis behält seine gültige Werferanzahl.

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 30 Testdateien, 251 Tests bestanden.

### Offene Punkte / bewusste Abgrenzung

- Keine UI-Änderungen in WP4. Der Löschdialog und die Auswahl der Variante
  folgen in WP7.
- Die Persistenz-/Gateway-Anbindung der Mitgliedslöschung folgt in WP5. Der
  von `applyMemberDeletion` gelieferte Saisonstand ist vollständig und
  referenziell konsistent; das bestehende `replace_season` speichert ihn
  transaktional.
- Die Anzeige persönlicher historischer Statistiken für gelöschte Mitglieder
  ist nicht Teil der Domain-Zuordnung: Highlights ohne Mitgliedsbezug bleiben
  in Gesamtzahlen und Übersichten erhalten, werden aber keinem Mitglied mehr
  persönlich zugerechnet.

## WP5 – Application-Schicht & Gateways

### Ziel

- Die in WP3 und WP4 entwickelte Domain-Logik vollständig über die
  Application-Schicht erreichbar machen.
- Die Regel-Löschung mit allen drei Strategien – insbesondere `keep-prices` –
  zuverlässig und transaktional persistieren.
- Die Mitgliederlöschung mit beiden Varianten über den bestehenden
  Saison-Speicherpfad persistieren.
- Fehler beim Speichern dürfen keinen teilweise veränderten Saisonstand
  hinterlassen.

### Umsetzung

- `src/application/profile.ts`:
  - `RuleReassignment` transportiert jetzt optional die Felder
    `retainedPricePerPayerCents`, `retainedRuleId`, `retainedRangeMin`,
    `retainedRangeMax`, `retainedCategory` und `retainedAt`.
  - `ProfileSession.deletePriceRule` berechnet die Änderung weiterhin über
    `applyRuleDeletion` und übergibt für alle betroffenen Highlights die
    vollständige Neu-Zuordnung einschließlich der `retained*`-Felder. Bei
    `keep-highlights` werden diese ausdrücklich als `null` gesendet, damit eine
    frühere Beibehaltung zuverlässig beendet wird.
  - Neue Methode `ProfileSession.deleteMember(memberId, strategy)` verwendet
    die WP4-Fassade `deleteMember` und speichert den vollständigen neuen
    Saisonstand über den bestehenden `update`/`saveSeason`-Pfad.
  - Der `update`-Pfad aktualisiert `currentSeason` erst nach erfolgreichem
    Speichern. Ein Speicherfehler lässt den bisherigen Stand unverändert.
- Rust-Persistenz (`persistence-core`):
  - `RuleDeletionStrategy` um `KeepPrices` erweitert.
  - `RuleReassignment` um dieselben optionalen `retained*`-Felder ergänzt;
    die Felder sind mit `#[serde(default)]` rückwärtskompatibel.
  - `delete_price_rule` behandelt `KeepHighlights` und `KeepPrices` über
    denselben Transaktionspfad: Regel löschen, anschließend die von der
    Anwendung gelieferten Neu-Zuordnungen schreiben.
  - Die gemeinsame Hilfsfunktion `apply_reassignments` schreibt `rule_id` und
    alle `retained*`-Spalten. Nicht gesetzte Werte werden als `NULL`
    geschrieben; dadurch beendet eine Neuberechnung eine frühere Beibehaltung.
    `apply_rule_assignments` nutzt dieselbe Hilfsfunktion.
  - Löschung, Neu-Zuordnung und Commit erfolgen in einer Transaktion. Bei
    einem Fehler wird nichts teilweise gespeichert.
- Bestehende `.hkc`-Profile bleiben kompatibel: Schema-V2-Migrationen legen
  die `retained*`-Spalten und die optionalen Werferbezüge an; `keep-prices`
  verwendet ausschließlich diese bereits migrierten Spalten.

### Tests

- `src/application/__tests__/profileSession.test.ts` um fünf Tests erweitert:
  - `keep-prices` löscht die Regel und übergibt die vollständige
    Preis-Momentaufnahme an das Gateway.
  - Ein Gateway-Fehler bei der Regel-Löschung lässt den bisherigen
    Saisonstand unverändert.
  - Mitgliedslöschung mit `keep-highlights` entfernt Mitglied und Snapshots,
    behält Highlights und historische Werfernamen.
  - Mitgliedslöschung mit `delete-highlights` entfernt Mitglied und sämtliche
    beteiligten Highlights.
  - Ein Speicherfehler bei der Mitgliedslöschung lässt den bisherigen
    Saisonstand unverändert und schreibt nichts.
- Der In-Memory-Test-Gateway verwendet jetzt dieselbe Domain-Funktion
  `applyRuleDeletion` wie die Anwendung und unterstützt dadurch alle drei
  Löschstrategien.
- Rust-Integrationstests:
  - `deleting_a_rule_and_keeping_prices_persists_retained_snapshots` prüft die
    persistierte Preis-Momentaufnahme für mehrere Highlights.
  - `deleting_a_rule_and_keeping_highlights_clears_existing_retained_prices`
    prüft, dass eine frühere Beibehaltung durch `keep-highlights` beendet wird.

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 30 Testdateien, 256 Tests bestanden.
- `cargo test` (persistence-core)  
  Ergebnis: 8 Unit-Tests und 16 Integrationstests bestanden.
- `cargo fmt --check` (persistence-core) ohne Abweichungen.

### Offene Punkte / bewusste Abgrenzung

- Keine UI-Änderungen in WP5. Die Auswahl von `keep-prices` im
  Preisregel-Dialog folgt in WP6, der Mitglieder-Löschdialog in WP7.
- Ein vollständiger Tauri-`cargo check` bleibt auf diesem System wegen
  fehlender GUI-Systembibliotheken nicht möglich. Maßgeblich sind die
  persistence-core-Tests und der Windows-Build über GitHub Actions.

## WP6 – Preislisten-UI

### Ziel

- Preis-, Bereichs-, Kategorie- und Statusänderungen ohne tatsächlich
  betroffene Highlights direkt speichern.
- Bei betroffenen Highlights eine bewusste Entscheidung zwischen
  Neuberechnung und vorübergehender Preis-Beibehaltung verlangen.
- Beim Löschen einer Regel die drei Varianten „Highlights löschen“,
  „Highlights neu bewerten“ und „Bisherige Preise beibehalten“ anbieten.
- Die tatsächlichen Auswirkungen vor der Änderung nachvollziehbar darstellen.

### Umsetzung

- Die Preislisten-Seite verwendet für alle Änderungen die WP3-Vorschauen:
  - `previewPriceRuleUpdate`
  - `previewPriceRuleActivation`
  - `previewPriceRuleDeletion`
- Änderungen an Preis, Bereich oder Kategorie ohne betroffene Highlights
  werden direkt gespeichert; es erscheint kein Bestätigungsdialog.
- Sind Highlights betroffen, erscheint ein Dialog mit den beiden Optionen:
  - „Alle Highlights aktualisieren“ (`recalculate`)
  - „Bisherige Preise beibehalten“ (`retain`)
- Der Dialog zeigt für die jeweils gewählte Option:
  - die konkrete Änderung (Preis, Bereich, Kategorie oder Status),
  - die Anzahl der betroffenen Highlights,
  - die betroffenen Spieltage,
  - die bisherigen und neuen Preise als kompakte Übergangsliste,
  - die Kasse gesamt vor/nach der Änderung inklusive Delta.
- Die Auswahl aktualisiert die Vorschau unmittelbar, sodass die angezeigten
  Summen immer zur gewählten Strategie passen.
- Aktivieren und Deaktivieren verwenden denselben Dialog und dieselbe
  Strategiewahl. Ohne betroffene Highlights erfolgt die Statusänderung direkt.
  Auch eine Statusänderung über das Bearbeitungsformular wird erkannt.
- Der Löschdialog bietet jetzt drei ausdrücklich benannte Varianten:
  - „Highlights löschen“ (`delete-highlights`)
  - „Highlights neu bewerten“ (`keep-highlights`)
  - „Bisherige Preise beibehalten“ (`keep-prices`)
- Die drei Löschvarianten werden auch dann angeboten, wenn keine Highlights
  betroffen sind; ein Hinweis erklärt dann, dass die Auswahl keine Auswirkung
  hat.
- Die Texte erklären die tatsächliche Wirkung. Insbesondere beschreibt
  „Bisherige Preise beibehalten“ die Beibehaltung als vorübergehende
  Momentaufnahme und weist darauf hin, dass eine spätere vollständige
  Neuberechnung die Preise weiterhin aktualisieren kann.
- Der einleitende Hinweis auf der Seite wurde entsprechend angepasst. Layout,
  Tabs, Tabelle, Formular und bestehende Bedienabläufe bleiben unverändert.

### Tests

- `src/ui/pages/PriceListPage.test.tsx` um sechs Tests auf insgesamt zwölf
  Tests erweitert:
  - Preisänderung ohne betroffene Highlights wird direkt gespeichert.
  - Preisänderung mit betroffenen Highlights zeigt Anzahl, Spieltag,
    Preisentwicklung und Beitragsdelta.
  - Auswahl „Bisherige Preise beibehalten“ speichert die Momentaufnahme und
    zeigt ein Delta von 0,00 €.
  - Deaktivierung ohne betroffene Highlights erfolgt direkt.
  - Aktivierung mit betroffenen, bisher unzugeordneten Highlights zeigt den
    Bestätigungsdialog und ordnet sie anschließend zu.
  - Regel-Löschung mit allen drei Varianten, inklusive `keep-prices` und
    Löschung ohne betroffene Highlights.
- Die Tests prüfen zusätzlich den tatsächlich gespeicherten Saisonstand
  (Regelpreis, Regelzuordnung und `retained*`-Felder), nicht nur die Anzeige.

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 30 Testdateien, 262 Tests bestanden.

### Offene Punkte / bewusste Abgrenzung

- Keine Mitglieder- oder Spieltags-UI in WP6. Mitglieder-Löschdialog und
  Spieltags-Anpassungen folgen in WP7/WP8.
- Die tatsächliche Preis-, Bereichs- und Statusänderung bleibt in der Domain;
  die Oberfläche dupliziert keine fachliche Berechnung.

## WP7 – Mitglieder-UI: Löschen

### Ziel

- Neben der unveränderten Archivierung eine separate Aktion „Löschen“ für
  aktive und archivierte Mitglieder anbieten.
- Vor der endgültigen Löschung genau zwei Varianten zur Wahl stellen:
  - „Mitglied und alle Highlights löschen“
  - „Mitglied löschen, Highlights behalten“
- Die Auswirkungen vor der Bestätigung verständlich darstellen und eine
  versehentliche Löschung ausschließen.
- Die bestehende WP4-/WP5-Logik verwenden, ohne Geschäftslogik in React zu
  duplizieren.

### Umsetzung

- `MembersPage` erhält eine neue Eigenschaft `deleteMember`. `AppShell`
  verbindet sie direkt mit `ProfileSession.deleteMember`, sodass die
  transaktionale Speicherung aus WP5 genutzt wird.
- Die Aktionsspalte zeigt für aktive Mitglieder weiterhin „Bearbeiten“ und
  „Archivieren“ und zusätzlich „Löschen“. Archivierte Mitglieder behalten
  „Reaktivieren“ und erhalten ebenfalls „Löschen“. Der bisherige
  Archivierungsablauf bleibt unverändert.
- Der Löschdialog bietet genau zwei Radiooptionen:
  - „Mitglied und alle Highlights löschen“ (`delete-highlights`)
  - „Mitglied löschen, Highlights behalten“ (`keep-highlights`)
- Die Bestätigungsschaltfläche bleibt deaktiviert, bis eine Variante gewählt
  wurde. Ein Klick auf „Löschen“ öffnet nur den Dialog; gelöscht wird erst nach
  ausdrücklicher Bestätigung.
- Die Vorschau wird für die jeweils gewählte Variante über
  `previewMemberDeletion` berechnet und zeigt:
  - die Anzahl der betroffenen Highlights,
  - die betroffenen Spieltage,
  - die Anzahl der betroffenen Doppel-Shortlegs,
  - die Kasse gesamt vor/nach inklusive Delta,
  - das Soll des Mitglieds vor/nach,
  - die Anzahl der verbleibenden Mitglieder.
- Bei „Mitglied löschen, Highlights behalten“ erklärt der Dialog zusätzlich,
  wie viele Highlights mit dem historischen Werfernamen erhalten bleiben und
  wie viele Werferzuordnungen vom Mitglied gelöst werden.
- Nach erfolgreicher Löschung übernimmt die Ansicht den zurückgegebenen
  Saisonstand; das Mitglied verschwindet aus der aktiven und archivierten
  Liste. Schlägt das Speichern fehl, bleibt der Dialog geöffnet, zeigt den
  Fehler an und das Mitglied bleibt erhalten.
- Die Anzahl der betroffenen Doppel-Shortlegs wird lediglich aus den von der
  Vorschau gemeldeten Highlight-IDs und `eventType === "double"` abgeleitet.
  Die fachliche Löschung selbst bleibt vollständig in der Domain.

### Tests

- `src/ui/pages/MembersPage.test.tsx` um fünf Tests auf insgesamt elf Tests
  erweitert:
  - Vorschau mit betroffenen Highlights, Spieltag, Doppel-Shortleg und
    Kasse; anschließende Löschung von Mitglied und Highlights.
  - Zweite Variante mit Erhalt der Highlights, historischem Werfernamen und
    gelösten Werferzuordnungen.
  - Abbruch ohne Änderung.
  - Fehler beim Speichern mit erhaltenem Mitglied und sichtbarer Fehlermeldung.
  - Löschung eines archivierten Mitglieds.
- Die Tests prüfen zusätzlich den tatsächlich gespeicherten Saisonstand
  (Mitgliederliste, Highlight-Anzahl und historische Werferbezüge).

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 30 Testdateien, 267 Tests bestanden.

### Offene Punkte / bewusste Abgrenzung

- Keine Spieltags-UI und keine Theme-Änderungen in WP7. Diese folgen in
  WP8 bzw. den späteren Arbeitspaketen.
- Die Archivierung, Mitgliederstatistiken und bestehenden Tabellen bleiben
  unverändert; die Löschung ist eine zusätzliche, getrennte Aktion.

## WP8 – Spieltags-UI

### Ziel

- Die Detailbereiche eines Spieltags in eine klare, nachvollziehbare
  Reihenfolge bringen.
- Doppel-Shortlegs ausschließlich über „Highlight hinzufügen“ erfassen.
- Beibehaltene Preise und historische Werfer gelöschter Mitglieder sichtbar
  und korrekt darstellen.
- Beitragsregeln, Berechnungslogik und bestehende Bedienabläufe unverändert
  lassen.

### Umsetzung

- Die Detailansicht zeigt die Bereiche jetzt in dieser Reihenfolge:
  1. Spieltag-Kopfdaten und Kennzahlen
  2. Erfasste Highlights einschließlich „Highlight hinzufügen“
  3. Mitglieder-Highlight-Raster
  4. Doppel-Shortlegs
  5. Beitragspflicht je Mitglied
  6. Doppel-Shortleg-Abrechnung
- Die separate Schaltfläche „Doppel-Shortleg hinzufügen“ wurde aus dem
  Doppel-Shortleg-Bereich entfernt. Ein Hinweis erklärt, dass Doppel-Shortlegs
  über „Highlight hinzufügen“ mit der Art „Doppel-Shortleg“ erfasst werden.
  Die vorhandene Erfassungslogik mit zwei Werfern bleibt vollständig erhalten.
- Die Preisanzeige verwendet jetzt `resolveHighlightPrice` statt einer eigenen
  Suche nach der aktuellen Preisregel. Dadurch bleiben beibehaltene Preise
  sichtbar, auch wenn die ursprüngliche Regel inzwischen gelöscht wurde.
- Beibehaltene Preise werden dezent mit dem Badge „beibehalten“ markiert. Ein
  Tooltip erklärt die Herkunft aus einer früheren Regelzuordnung und die
  Möglichkeit einer späteren vollständigen Neuberechnung.
- Die Ereignisliste zeigt bei Highlights mit gelöschten Mitgliedern weiterhin
  die historischen Namen und kennzeichnet sie mit „historische Werfer
  (Mitglied gelöscht)“.
- Die Doppel-Shortleg-Tabelle kennzeichnet jeden historischen Werfer einzeln,
  sodass Doppel-Shortlegs mit einem oder zwei gelöschten Werfern korrekt
  dargestellt werden.
- Im Bearbeitungsdialog eines historischen Highlights werden die Werfer als
  nicht auswählbare historische Angaben angezeigt. Der Highlight-Wert bleibt
  bearbeitbar; die Werfer können nicht erneut als aktive Mitglieder gewählt
  werden. Im Erfassungsdialog erscheinen gelöschte Mitglieder nicht als
  Werferoption.
- Die eigentlichen Beitragsregeln, die Berechnungslogik und die bestehenden
  Tabellen-, Bearbeitungs- und Löschfunktionen bleiben unverändert.

### Tests

- `src/ui/pages/GameDaysPage.test.tsx` um drei Tests auf insgesamt 18 Tests
  erweitert:
  - Prüfung der neuen Reihenfolge der fünf Detailbereiche.
  - Fehlen der separaten Doppel-Shortleg-Schaltfläche und Vorhandensein der
    Doppel-Shortleg-Art im allgemeinen Erfassungsdialog.
  - Beibehaltene Preise nach gelöschter Preisregel in Ereignisliste und
    Doppel-Shortleg-Tabelle inklusive Badge und Tooltip.
  - Historische Werfer in Einzel- und Doppel-Highlights sowie im
    Bearbeitungsdialog; gelöschte Mitglieder fehlen in der Werferauswahl.
- Die bestehenden Tests zur Erfassung, Bearbeitung, Löschung, Filterung und
  Doppel-Shortleg-Abrechnung bleiben unverändert bestehen.

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 30 Testdateien, 270 Tests bestanden.

### Offene Punkte / bewusste Abgrenzung

- Keine Theme-Änderungen und keine weiteren Arbeitspakete in WP8.
- Die Beitrags- und Berechnungslogik wurde nicht verändert; die Anpassungen
  betreffen ausschließlich Reihenfolge und Darstellung der Spieltags-UI.




## WP10 – Zentrales Theme-System

### Ziel

- Genau zwei zentrale Themes: Light Mode und Dark Mode.
- Light Mode bleibt der Standard; bestehende Installationen starten ohne
  gespeicherte Auswahl weiterhin hell.
- Die Auswahl wird dauerhaft gespeichert und beim nächsten Start
  wiederhergestellt.
- Ein gut erreichbarer Umschalter in der bestehenden Oberfläche.
- Vollständige Abdeckung aller Seiten, Formulare, Tabellen, Dialoge,
  Auswahlfelder und Statusanzeigen über zentrale CSS-Variablen.

### Umsetzung

- Neues zentrales Theme-Modul `src/ui/theme.ts`:
  - Typ `Theme = "light" | "dark"` mit Light Mode als Standard.
  - Persistenz unter `highlightkasse.theme.v1` über eine testbare
    `ThemeStore`/`ThemeManager`-Struktur.
  - `initializeTheme()` liest die gespeicherte Auswahl und wendet sie
    synchron an.
  - `applyTheme()` setzt `data-theme` und `color-scheme` am
    Dokumentwurzelelement. Dadurch passen auch native Eingabeelemente,
    Dropdowns und Bildlaufleisten zum Theme.
- Der Theme-Umschalter `src/ui/components/ThemeToggle.tsx` ist in der
  Startansicht im Kopfbereich und in der AppShell in der oberen Leiste
  erreichbar. Er wechselt direkt zwischen „Dark Mode“ und „Light Mode“,
  ohne zusätzlichen Dialog.
- `src/main.tsx` wendet das gespeicherte Theme vor dem ersten Rendern an.
- `index.html` setzt Light Mode als Ausgangszustand und liest die
  gespeicherte Auswahl bereits in einem kurzen Inline-Skript, um ein
  sichtbares Aufblitzen des falschen Themes beim Start zu vermeiden.
- `src/styles.css` verwendet einen zentralen Token-Satz für Flächen, Text,
  Navigation, Akzente, Statusfarben, Schatten, Fokusringe und Overlays.
  Der Light Mode behält die bisherigen Farbwerte. Der Dark Mode definiert
  denselben Token-Satz mit dunklen, abgestuften Flächen, heller Schrift und
  dezenten Teal-Akzenten.
- Fest codierte Farben in Komponentenregeln wurden durch zentrale Variablen
  ersetzt, darunter:
  - Startansicht, Aktionskarten und Verlaufsliste,
  - Tabellen, Zeilen-Hover und Badges,
  - Formulare, Eingabefelder, Fokusringe und Platzhalter,
  - Dialoge, Modal-Overlay und Schatten,
  - Warnungen, Fehler, Speicherstatus und Gefahrenschaltflächen,
  - Filterchips, Rasterzellen und Navigationszustände.
- Native Auswahllisten und Platzhalter wurden ausdrücklich an das aktive
  Theme angebunden.

### Tests

- Neues `src/ui/theme.test.tsx` mit 8 Tests:
  - Light Mode ist Standard.
  - Umschalten zwischen Light und Dark Mode.
  - Speicherung der Auswahl.
  - Wiederherstellung nach einem simulierten Neustart.
  - Umgang mit ungültigen gespeicherten Werten.
  - Theme-Anwendung auf die Startansicht inklusive `data-theme`,
    `color-scheme` und gespeicherter Auswahl.
  - Wiederherstellung in der Startansicht.
  - Beide Themes definieren denselben zentralen Token-Satz.
- `src/ui/layout/AppShell.test.tsx` um einen Test auf insgesamt 5 Tests
  erweitert:
  - Light Mode und Dark Mode werden auf die Shell angewendet.
  - Bestehende Seiten und Dialoge funktionieren in beiden Modi.
  - Die Auswahl wird beim Umschalten gespeichert.
- Die bestehenden Tests für Startansicht, Navigation, Mitglieder,
  Preisliste und Spieltage bleiben unverändert bestehen.

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`
  Ergebnis: 31 Testdateien, 280 Tests bestanden.
- Gezielte Prüfung der CSS-Variablen:
  - Alle verwendeten `var(--…)`-Tokens sind definiert.
  - Außerhalb der Token-Definitionen verbleiben keine fest codierten
    Hex- oder `rgba()`-Farben in `src/styles.css`.
  - Light und Dark Mode definieren denselben Satz zentraler Tokens.
- Sichtprüfung der Startansicht in Light und Dark Mode im Browser:
  - Hintergrund, Text, Aktionskarten, Eingabefelder und Umschalter sind in
    beiden Modi lesbar und klar getrennt.

### Offene Punkte / bewusste Abgrenzung

- Keine allgemeine Designüberarbeitung aus WP11.
- Keine Änderung an Fachlogik, Persistenzformat der Saison oder Navigation.
- Die Theme-Auswahl ist eine lokale Bedienereinstellung und nicht Teil der
  `.hkc`-Saison-Datei.

## WP11 – Zurückhaltendes Design

### Ziel

- Die Oberfläche weniger nach einem generischen Dashboard und stärker nach
  einer professionellen Desktop-Anwendung gestalten.
- Karten, Rahmen, Schatten und starke Rundungen reduzieren.
- Teal nur noch als zurückhaltenden Akzent einsetzen; Statusfarben nur dort,
  wo sie eine konkrete Bedeutung tragen.
- Abstände und Typografie straffen, ohne Lesbarkeit oder Responsivität zu
  verlieren.
- Light und Dark Mode gleichermaßen überarbeiten.

### Umsetzung

- Die zentralen Design-Tokens in `src/styles.css` wurden beruhigt:
  - neutrale, graustichige Flächen und Rahmen statt blaugrüner Tönungen,
  - dunklere, entsättigte Sidebar ohne starke Akzentfärbung,
  - Teal bleibt als Akzent für primäre Aktionen, Fokus und ausgewählte
    Navigation erhalten,
  - Warn- und Gefahrenfarben wurden entsättigt,
  - `--radius` auf `6px`, `--radius-sm` auf `4px` reduziert,
  - dekorative Schatten, Verläufe und transluzente Flächen entfernt;
    lediglich der Modaldialog behält einen weichen Schatten.
- Container und Flächen:
  - `.panel` ist keine Karte mehr, sondern ein durch eine obere Trennlinie
    gegliederter Inhaltsbereich ohne eigenen Hintergrund.
  - `.summary-card` bleibt als Klasse erhalten, wird aber als rahmenloser
    KPI-Block dargestellt. Die bestehenden Tests und Komponenten bleiben
    unverändert.
  - `.export-card` wurde zu einem flachen, durch eine untere Linie getrennten
    Bereich.
  - Filterleiste, leere Zustände, Tabellen, Tabs und Radio-Karten verwenden
    deutlich weniger Rahmen und Hintergrundflächen.
  - Die Startansicht verzichtet auf den radialen Hintergrundverlauf und
    übergroße Aktionskarten; die primäre Aktion wird nur noch durch eine
    schmale Teal-Kante markiert.
- Typografie, Abstände und Tabellen:
  - Seiten-, Panel- und Kartenüberschriften wurden verkleinert und enger
    gesetzt.
  - Tabellenzellen, Buttons, Formularfelder, Badges und Dialoge sind
    kompakter; die Tabellenkopfzeile bleibt klar lesbar.
  - Tabellenaktionen stehen in einem kompakten Zweispalten-Raster, wodurch
    die Zeilenhöhe in Mitglieder- und Spieltagslisten sinkt.
  - Aktionsbuttons im Seitenkopf bleiben einzeilig; der Zurück-Button im
    Spieltagskopf nimmt nur seine Inhaltsbreite ein.
- Farbige Statusflächen:
  - Badges für „aktiv“ sind neutral; nur „inaktiv“ bleibt gedämpft.
  - Speicherstatus zeigt Farbe ausschließlich über Punkt und Text, nicht über
    eine farbige Fläche.
  - Löschen-Buttons sind rot umrandet statt flächig gefüllt.
  - Export-Buttons in den PDF-Karten sind neutral umrandet und werden erst
    beim Hover teal akzentuiert.
- Responsivität:
  - Die obere Leiste bricht auf schmalen Ansichten um, sodass Theme-Umschalter
    und Speicherstatus nicht abgeschnitten werden.
  - Bestehende Breakpoints, Navigation und Bedienabläufe bleiben erhalten.

### Tests

- Keine fachlichen oder strukturellen Komponentenänderungen; die vorhandenen
  Tests bleiben unverändert.
- `.summary-card` bleibt als Markup und Klasse erhalten.
- Die zentrale CSS-Prüfung bestätigt:
  - alle verwendeten `var(--…)`-Tokens sind definiert,
  - es gibt keine ungenutzten Tokens,
  - außerhalb der Token-Definitionen sind keine fest codierten Hex- oder
    `rgba()`-Farben vorhanden.

### Ausgeführte Prüfungen

- `npx tsc --noEmit` ohne Fehler.
- `npm test`  
  Ergebnis: 31 Testdateien, 280 Tests bestanden.
- Sichtprüfung im Browser mit einem temporären In-Memory-Vorschauprofil:
  - Gesamtübersicht, Mitglieder, Preisliste und ein geöffneter Spieltag,
  - jeweils in Light und Dark Mode,
  - zusätzlich die schmale responsive Ansicht.
  Das Vorschauprofil und die temporären Vorschau-Dateien wurden anschließend
  vollständig entfernt.

### Offene Punkte / bewusste Abgrenzung

- Keine Änderung an Navigation, Geschäftslogik, Tabelleninhalten oder
  Funktionen.
- Keine Umgestaltung der Komponentenstruktur; die Überarbeitung erfolgte
  zentral über `src/styles.css`.
- Dokumentations- und Release-Abschlussarbeiten bleiben WP12 vorbehalten.

## WP12 – Dokumentation und Abschlussprüfung

### Ziel

- Die gesamte Dokumentation auf den tatsächlichen Funktionsstand 1.1.0
  bringen.
- Überholte oder widersprüchliche Aussagen zu Migration, Preisen,
  Mitgliederlöschung, Themes und Windows-Build entfernen.
- Die vollständige Prüfsuite ausführen und das Repository abschließend
  auditieren.
- Einen aussagekräftigen lokalen Commit für den gesamten Entwicklungsstand
  erstellen.

### Dokumentation

Aktualisiert wurden:

- `README.md`
  - Titel und Funktionsstand 1.1.0,
  - Schema-Migration 1 → 2,
  - historische Werfer, Preis-Beibehaltung, Regel- und
    Mitgliederlöschstrategien,
  - Light-/Dark-Theme und zurückhaltendes Design,
  - Hinweis, dass die technische Version bis zur Freigabe `1.0.0` bleibt.
- `README_START_HIER.md`
  - Status und Grundentscheidungen an 1.1.0 angepasst,
  - archivierte und endgültig gelöschte Mitglieder sauber getrennt,
  - Preis-Beibehaltung als vorübergehende Ausnahme dokumentiert,
  - Windows-Build über GitHub Actions statt lokaler Windows-Pflicht.
- `README_DEVELOPER.md`
  - Schema-Version 2, Migrationsablauf und `retained_*`-Felder,
  - neue Domain-Module und Tests,
  - Theme- und Build-Hinweise,
  - Architekturregeln für Regel- und Mitgliederlöschung.
- `PROJECT_OVERVIEW.md`
  - Umfang von 1.1.0 inklusive WP1–WP11,
  - präzisierte Preis- und Mitgliederregeln,
  - Abgrenzung zu einer unveränderlichen Preis-Historie.
- `BUSINESS_RULES.md`
  - endgültige Mitgliedslöschung mit `delete-highlights` und
    `keep-highlights` (neuer Abschnitt 2.6),
  - historische Werfer ohne Mitgliedsbezug,
  - drei Regel-Löschstrategien,
  - Strategien `recalculate` und `retain` bei Regeländerungen,
  - neuer Abschnitt 3.9 zur vorübergehenden Preis-Beibehaltung,
  - beibehaltene Preise in Abrechnung und Statistik,
  - Datenintegritäts- und Migrationsregeln.
- `DATA_MODEL.md`
  - Schema V2 mit `retained_*`-Spalten und optionaler
    `highlight_event_thrower.member_id`,
  - Löschregeln für beide Mitgliederlöschstrategien,
  - eigener Abschnitt zur Migration V1 → V2,
  - präzisierte Snapshot- und Preisregeln.
- `UI_DESIGN.md`
  - Light-/Dark-Theme und Theme-Umschalter,
  - zurückhaltendes Design,
  - Mitgliederlöschdialog mit Vorschau,
  - Regeländerungs- und Regel-Löschdialoge mit Strategien,
  - neue Reihenfolge der Spieltagsbereiche,
  - Badge „beibehalten“ und Kennzeichnung historischer Werfer,
  - Doppel-Shortleg-Erfassung nur über „Highlight hinzufügen“.
- `TECHNICAL_REQUIREMENTS.md`
  - Schema V2, Migration, Strategien und Retention,
  - Application-/Persistence-Anbindung,
  - Theme-System,
  - Windows-Build über GitHub Actions,
  - erweiterte Testanforderungen.
- `TEST_PLAN.md`
  - Preis-Beibehaltung und ihre Beendigung,
  - alle drei Regel-Löschstrategien,
  - beide Mitgliederlöschstrategien und historische Werfer,
  - Schema-Migration 1 → 2,
  - Theme-Tests,
  - Abnahmekriterien für Actions-Build, Artefakt und Tag-Release.
- `OPENCODE_PROMPTS.md`
  - historischer Hinweis ergänzt; die Prompt-Historie der Basisversion
    bleibt erhalten, wird aber durch die aktuellen Dokumente eingeordnet.
- `BUILD_WINDOWS.md`
  - vollständig auf GitHub Actions umgestellt,
  - Trigger, Artefakt `Highlightkasse-Windows-Installer`, Tag-Prüfung und
    GitHub-Release dokumentiert,
  - lokale Fedora-Prüfungen und manueller Windows-Abnahmetest getrennt.
- `OPEN_POINTS.md`
  - Windows-Build und CI nicht mehr als offen geführt,
  - verbleibend: Versionssprung/Release-Tag, manueller Windows-Laufzeittest,
    Code-Signing sowie optionale Härtungen.
- `KNOWN_LIMITATIONS.md`
  - Windows-Build über Actions, fehlender lokaler Windows-Laufzeittest,
    unsignierter Installer, kein Updater,
  - Theme als lokale Einstellung,
  - Preis-Beibehaltung als vorübergehende Momentaufnahme.

### Abschlussprüfungen

- `npx tsc --noEmit` – ohne Fehler.
- `npm test` – 31 Testdateien, 280 Tests bestanden.
- `npm run build` – TypeScript-Prüfung und Vite-Produktions-Build erfolgreich.
- `cargo test --manifest-path src-tauri/persistence-core/Cargo.toml` –
  8 Unit-Tests und 16 Integrationstests bestanden, darunter:
  - Migration Schema 1 → 2 mit Sicherungskopie und Datenerhalt,
  - Werfer ohne Mitgliedsbezug und doppelte Shortlegs,
  - `keep-prices` und `keep-highlights` in der Persistenz,
  - transaktionale Regel-Löschung.
- `cargo fmt --manifest-path src-tauri/persistence-core/Cargo.toml -- --check`
  – ohne Abweichungen.

Hinweis zur lokalen Umgebung: Auf dem Fedora-System war kein C-Compiler
(`cc`) installiert. Für den Rust-Testlauf wurde daher ein temporärer
Zig-`cc`-Wrapper außerhalb des Repositories verwendet. Es wurden keine
Projektdateien oder Build-Konfigurationen dafür geändert. Der Windows-Build
bleibt davon unberührt und läuft über GitHub Actions.

### Repository-Audit

- `git status` und `git diff` geprüft; keine temporären Dateien,
  Sicherungskopien oder `.hkc`-Testdateien im Arbeitsbaum.
- `dist/` ist über `.gitignore` ausgeschlossen.
- Versionsnummern unverändert `1.0.0` in:
  - `package.json`,
  - `src-tauri/tauri.conf.json`,
  - `src-tauri/Cargo.toml`,
  - `src-tauri/persistence-core/Cargo.toml`.
- Kein Push, kein neuer Tag und kein GitHub-Release im Rahmen von WP12.
  Der bestehende Basis-Tag `v1.0.0` bleibt unverändert.

### Ergebnis

WP12 ist abgeschlossen. Der vollständige Entwicklungsstand 1.1.0 ist lokal
committet. Die Version bleibt bis zur ausdrücklichen Freigabe auf `1.0.0`.
Offen bleiben nur der Versionssprung mit Tag/Release, der manuelle
Windows-Laufzeittest und das optionale Code-Signing.
