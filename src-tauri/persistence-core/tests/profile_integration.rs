//! Integrationstests für die Prompt-4-Fälle 1–10.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use highlightkasse_persistence::database::create_backup;
use highlightkasse_persistence::schema::MIGRATIONS;
use highlightkasse_persistence::{
    ArchiveOption, Category, DoubleBillingMode, EventType, GameDay, GameDayMember, HighlightEvent,
    Member, MemberStatus, PersistenceError, PriceRule, ProfileManager, RuleDeletionStrategy,
    RuleReassignment, SeasonSnapshot, TeamProfile, Thrower, VenueType, APPLICATION_ID,
    CURRENT_SCHEMA_VERSION, SQLITE_APPLICATION_ID,
};
use rusqlite::{params, Connection};

const CREATED_AT: &str = "2026-09-01T10:00:00.000Z";
const UPDATED_AT: &str = "2026-09-02T10:00:00.000Z";

struct TempDirectory {
    path: PathBuf,
}

impl TempDirectory {
    fn new() -> Self {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "highlightkasse-integration-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&path).unwrap();
        Self { path }
    }

    fn path(&self, name: &str) -> PathBuf {
        self.path.join(name)
    }
}

impl Drop for TempDirectory {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.path).ok();
    }
}

fn member(id: i64, name: &str) -> Member {
    Member {
        id,
        display_name: name.to_string(),
        status: MemberStatus::Active,
        archive_option: None,
        archived_at: None,
        reactivated_at: None,
        created_at: CREATED_AT.to_string(),
        notes: None,
    }
}

fn snapshot(game_day_id: i64, member_id: i64, name: &str, is_liable: bool) -> GameDayMember {
    GameDayMember {
        game_day_id,
        member_id,
        is_liable,
        display_name_snapshot: name.to_string(),
        created_at: CREATED_AT.to_string(),
    }
}

fn rule(
    id: i64,
    category: Category,
    range_min: i64,
    range_max: i64,
    price: i64,
    active: bool,
) -> PriceRule {
    PriceRule {
        id,
        category,
        range_min,
        range_max,
        price_per_payer_cents: price,
        active,
        created_at: CREATED_AT.to_string(),
        updated_at: UPDATED_AT.to_string(),
    }
}

fn thrower(member_id: i64, order: i64, name: &str) -> Thrower {
    Thrower {
        member_id: Some(member_id),
        thrower_order: order,
        display_name_snapshot: name.to_string(),
    }
}

fn event(
    id: i64,
    game_day_id: i64,
    category: Category,
    value: i64,
    rule_id: Option<i64>,
    event_type: EventType,
    throwers: Vec<Thrower>,
) -> HighlightEvent {
    HighlightEvent {
        id,
        game_day_id,
        category,
        numeric_value: value,
        rule_id,
        event_type,
        throwers,
        retained_price_per_payer_cents: None,
        retained_rule_id: None,
        retained_range_min: None,
        retained_range_max: None,
        retained_category: None,
        retained_at: None,
        created_at: CREATED_AT.to_string(),
        updated_at: UPDATED_AT.to_string(),
    }
}

fn game_day(id: i64, position: i64, name: &str, mode: DoubleBillingMode) -> GameDay {
    GameDay {
        id,
        position,
        name: name.to_string(),
        date: Some("2026-09-10".to_string()),
        opponent: Some("Gegner".to_string()),
        venue_type: Some(VenueType::Home),
        start_time: Some("19:30".to_string()),
        note: None,
        double_billing_mode: mode,
        created_at: CREATED_AT.to_string(),
        updated_at: UPDATED_AT.to_string(),
    }
}

fn sample_season() -> SeasonSnapshot {
    let mut carla = member(3, "Carla");
    carla.status = MemberStatus::Archived;
    carla.archive_option = Some(ArchiveOption::A);
    carla.archived_at = Some(UPDATED_AT.to_string());

    SeasonSnapshot {
        profile: TeamProfile {
            id: 1,
            profile_name: "Testmannschaft".to_string(),
            season_label: Some("2026/27".to_string()),
            currency: "EUR".to_string(),
            default_double_billing_mode: DoubleBillingMode::ExemptBoth,
            created_at: CREATED_AT.to_string(),
            updated_at: UPDATED_AT.to_string(),
        },
        members: vec![member(1, "Alice"), member(2, "Bob"), carla],
        game_days: vec![
            game_day(1, 1, "Spieltag 1", DoubleBillingMode::ExemptBoth),
            game_day(2, 2, "Spieltag 2", DoubleBillingMode::HalfEach),
        ],
        game_day_members: vec![
            snapshot(1, 1, "Alice", true),
            snapshot(1, 2, "Bob", true),
            snapshot(1, 3, "Carla", true),
            snapshot(2, 1, "Alice", true),
            snapshot(2, 2, "Bob", false),
        ],
        price_rules: vec![
            rule(1, Category::Highscore, 171, 180, 100, true),
            rule(2, Category::Shortleg, 15, 17, 50, true),
            rule(3, Category::Highfinish, 100, 119, 200, true),
        ],
        highlights: vec![
            event(
                1,
                1,
                Category::Highscore,
                180,
                Some(1),
                EventType::Single,
                vec![thrower(1, 1, "Alice")],
            ),
            event(
                2,
                1,
                Category::Shortleg,
                16,
                Some(2),
                EventType::Single,
                vec![thrower(2, 1, "Bob")],
            ),
            event(
                3,
                1,
                Category::Shortleg,
                16,
                Some(2),
                EventType::Double,
                vec![thrower(1, 1, "Alice"), thrower(2, 2, "Bob")],
            ),
            event(
                4,
                2,
                Category::Highscore,
                171,
                Some(1),
                EventType::Single,
                vec![thrower(1, 1, "Alice")],
            ),
        ],
    }
}

fn other_season() -> SeasonSnapshot {
    let mut season = sample_season();
    season.profile.profile_name = "Andere Mannschaft".to_string();
    season.profile.season_label = Some("2027/28".to_string());
    season.members = vec![member(10, "Zoe")];
    season.game_days.clear();
    season.game_day_members.clear();
    season.price_rules.clear();
    season.highlights.clear();
    season
}

fn create_manager() -> ProfileManager {
    ProfileManager::new("0.1.0-test")
}

fn raw_connection(path: &Path) -> Connection {
    Connection::open(path).unwrap()
}

// ---------------------------------------------------------------------------
// 1. Profil erstellen
// ---------------------------------------------------------------------------

#[test]
fn profile_create_initializes_versioned_schema_and_empty_season() {
    let directory = TempDirectory::new();
    let path = directory.path("team.hkc");
    let mut manager = create_manager();

    let info = manager
        .create(
            &path,
            "Testmannschaft",
            Some("2026/27"),
            DoubleBillingMode::HalfEach,
            false,
        )
        .unwrap();

    assert_eq!(info.profile_name, "Testmannschaft");
    assert_eq!(info.season_label.as_deref(), Some("2026/27"));
    assert_eq!(info.meta.application_id, APPLICATION_ID);
    assert_eq!(info.meta.schema_version, CURRENT_SCHEMA_VERSION);
    assert!(path.exists());

    let season = manager.load_season().unwrap();
    assert_eq!(season.profile.profile_name, "Testmannschaft");
    assert_eq!(
        season.profile.default_double_billing_mode,
        DoubleBillingMode::HalfEach
    );
    assert!(season.members.is_empty());
    assert!(season.game_days.is_empty());
    assert!(season.game_day_members.is_empty());
    assert!(season.price_rules.is_empty());
    assert!(season.highlights.is_empty());

    manager.close();
    let connection = raw_connection(&path);
    let journal_mode: String = connection
        .query_row("PRAGMA journal_mode", [], |row| row.get(0))
        .unwrap();
    assert_eq!(journal_mode.to_lowercase(), "delete");
    let application_id: i64 = connection
        .query_row("PRAGMA application_id", [], |row| row.get(0))
        .unwrap();
    assert_eq!(application_id, SQLITE_APPLICATION_ID);
}

// ---------------------------------------------------------------------------
// 2.–5. Speichern, Schließen, erneut Öffnen, Daten vergleichen
// ---------------------------------------------------------------------------

#[test]
fn save_close_reopen_restores_the_full_season() {
    let directory = TempDirectory::new();
    let path = directory.path("saison.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Testmannschaft",
            Some("2026/27"),
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();

    let season = sample_season();
    manager.save_season(&season).unwrap();
    assert_eq!(manager.load_season().unwrap(), season);

    manager.close();
    assert!(matches!(
        manager.load_season(),
        Err(PersistenceError::NoProfileOpen)
    ));

    manager.open(&path).unwrap();
    assert_eq!(manager.load_season().unwrap(), season);
}

#[test]
fn renamed_profile_name_persists_without_changing_the_file_path() {
    let directory = TempDirectory::new();
    let path = directory.path("umbenannt.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Alte Mannschaft",
            Some("2026/27"),
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();

    let mut season = manager.load_season().unwrap();
    season.profile.profile_name = "Neue Mannschaft".to_string();
    manager.save_season(&season).unwrap();

    manager.close();
    manager.open(&path).unwrap();

    let reloaded = manager.load_season().unwrap();
    assert_eq!(reloaded.profile.profile_name, "Neue Mannschaft");
    assert_eq!(reloaded.profile.season_label.as_deref(), Some("2026/27"));
    assert!(path.exists());
}

// ---------------------------------------------------------------------------
// 6. Zweites Profil öffnen und Isolation prüfen
// ---------------------------------------------------------------------------

#[test]
fn profiles_are_isolated_and_only_one_is_open_at_a_time() {
    let directory = TempDirectory::new();
    let first_path = directory.path("erste.hkc");
    let second_path = directory.path("zweite.hkc");
    let mut manager = create_manager();

    manager
        .create(
            &first_path,
            "Testmannschaft",
            Some("2026/27"),
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    let first = sample_season();
    manager.save_season(&first).unwrap();

    assert!(matches!(
        manager.open(&second_path),
        Err(PersistenceError::AnotherProfileOpen(_))
    ));

    manager
        .create(
            &second_path,
            "Andere Mannschaft",
            Some("2027/28"),
            DoubleBillingMode::HalfEach,
            false,
        )
        .unwrap();
    let second = other_season();
    manager.save_season(&second).unwrap();
    assert_eq!(manager.load_season().unwrap(), second);

    manager.switch_to(&first_path).unwrap();
    assert_eq!(manager.load_season().unwrap(), first);

    manager.switch_to(&second_path).unwrap();
    assert_eq!(manager.load_season().unwrap(), second);

    manager.close();
    let mut independent = create_manager();
    independent.open(&first_path).unwrap();
    assert_eq!(independent.load_season().unwrap(), first);
    independent.switch_to(&second_path).unwrap();
    assert_eq!(independent.load_season().unwrap(), second);
}

// ---------------------------------------------------------------------------
// 7. Spieltag mit Daten endgültig löschen und Kaskade prüfen
// ---------------------------------------------------------------------------

#[test]
fn deleting_a_game_day_cascades_snapshots_highlights_and_throwers() {
    let directory = TempDirectory::new();
    let path = directory.path("kaskade.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Testmannschaft",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.save_season(&sample_season()).unwrap();

    manager.delete_game_day(1).unwrap();

    let season = manager.load_season().unwrap();
    assert_eq!(season.game_days.len(), 1);
    assert_eq!(season.game_days[0].id, 2);
    assert_eq!(season.game_days[0].position, 1);
    assert!(season
        .game_day_members
        .iter()
        .all(|snapshot| snapshot.game_day_id == 2));
    assert_eq!(season.game_day_members.len(), 2);
    assert_eq!(season.highlights.len(), 1);
    assert_eq!(season.highlights[0].id, 4);
    assert_eq!(season.highlights[0].throwers.len(), 1);

    manager.close();
    let connection = raw_connection(&path);
    let snapshot_rows: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM game_day_member WHERE game_day_id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(snapshot_rows, 0);
    let deleted_throwers: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM highlight_event_thrower
             WHERE highlight_event_id IN (1, 2, 3)",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(deleted_throwers, 0);
    let remaining_throwers: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM highlight_event_thrower WHERE highlight_event_id = 4",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(remaining_throwers, 1);
}

// ---------------------------------------------------------------------------
// 8. Beschädigte/inkompatible Datei prüfen
// ---------------------------------------------------------------------------

#[test]
fn corrupt_files_are_rejected_with_a_clear_error() {
    let directory = TempDirectory::new();
    let path = directory.path("kaputt.hkc");
    fs::write(&path, b"das ist keine sqlite-datenbank").unwrap();

    let mut manager = create_manager();
    let error = manager.open(&path).unwrap_err();
    assert!(
        matches!(error, PersistenceError::CorruptProfile(_)),
        "unerwarteter Fehler: {error:?}"
    );
}

#[test]
fn incompatible_files_are_rejected() {
    let directory = TempDirectory::new();
    let mut manager = create_manager();

    let foreign_path = directory.path("fremd.hkc");
    {
        let connection = Connection::open(&foreign_path).unwrap();
        connection
            .execute_batch("CREATE TABLE fremd (id INTEGER PRIMARY KEY);")
            .unwrap();
    }
    let error = manager.open(&foreign_path).unwrap_err();
    assert!(matches!(error, PersistenceError::IncompatibleProfile(_)));

    let wrong_id_path = directory.path("falsche-kennung.hkc");
    manager
        .create(
            &wrong_id_path,
            "Test",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.close();
    {
        let connection = raw_connection(&wrong_id_path);
        connection
            .execute("UPDATE app_meta SET application_id = 'fremd'", [])
            .unwrap();
    }
    let error = manager.open(&wrong_id_path).unwrap_err();
    assert!(matches!(error, PersistenceError::IncompatibleProfile(_)));

    let future_path = directory.path("zukunft.hkc");
    manager
        .create(
            &future_path,
            "Test",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.close();
    {
        let connection = raw_connection(&future_path);
        connection
            .execute("UPDATE app_meta SET schema_version = 999", [])
            .unwrap();
        connection.pragma_update(None, "user_version", 999).unwrap();
    }
    let error = manager.open(&future_path).unwrap_err();
    assert!(matches!(error, PersistenceError::IncompatibleProfile(_)));
}

#[test]
fn wrong_extension_and_missing_file_are_rejected() {
    let directory = TempDirectory::new();
    let mut manager = create_manager();

    let wrong_extension = directory.path("profil.txt");
    fs::write(&wrong_extension, b"").unwrap();
    assert!(matches!(
        manager.open(&wrong_extension),
        Err(PersistenceError::InvalidFileExtension(_))
    ));
    assert!(matches!(
        manager.create(
            &wrong_extension,
            "Test",
            None,
            DoubleBillingMode::ExemptBoth,
            false
        ),
        Err(PersistenceError::InvalidFileExtension(_))
    ));

    assert!(matches!(
        manager.open(&directory.path("fehlt.hkc")),
        Err(PersistenceError::NotFound(_))
    ));
}

// ---------------------------------------------------------------------------
// 9. Preisregel löschen mit „Highlights behalten“ und Neuberechnung
// ---------------------------------------------------------------------------

#[test]
fn deleting_a_rule_and_keeping_highlights_sets_rule_to_null_and_applies_recalculation() {
    let directory = TempDirectory::new();
    let path = directory.path("regel-behalten.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Testmannschaft",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.save_season(&sample_season()).unwrap();

    let outcome = manager
        .delete_price_rule(
            1,
            RuleDeletionStrategy::KeepHighlights,
            &[1],
            &[RuleReassignment {
                highlight_id: 1,
                rule_id: None,
                retained_price_per_payer_cents: None,
                retained_rule_id: None,
                retained_range_min: None,
                retained_range_max: None,
                retained_category: None,
                retained_at: None,
            }],
        )
        .unwrap();

    assert_eq!(outcome.affected_highlight_ids, vec![1]);
    assert!(outcome.deleted_highlight_ids.is_empty());

    let season = manager.load_season().unwrap();
    assert!(season.price_rules.iter().all(|rule| rule.id != 1));
    let kept = season
        .highlights
        .iter()
        .find(|highlight| highlight.id == 1)
        .unwrap();
    assert_eq!(kept.rule_id, None);
    // Auch das zweite Highlight, das auf Regel 1 verwies, wird durch
    // ON DELETE SET NULL auf NULL gesetzt.
    let other = season
        .highlights
        .iter()
        .find(|highlight| highlight.id == 4)
        .unwrap();
    assert_eq!(other.rule_id, None);

    // Von der Domain berechnete Neu-Zuordnung wird transaktional gespeichert.
    let mut recalculated = season.clone();
    recalculated
        .price_rules
        .push(rule(4, Category::Highscore, 171, 180, 120, true));
    for highlight in &mut recalculated.highlights {
        if highlight.id == 1 || highlight.id == 4 {
            highlight.rule_id = Some(4);
        }
    }
    manager.save_season(&recalculated).unwrap();
    let loaded = manager.load_season().unwrap();
    assert_eq!(
        loaded
            .highlights
            .iter()
            .find(|highlight| highlight.id == 1)
            .unwrap()
            .rule_id,
        Some(4)
    );

    // Einzelne Neuberechnungen können auch ohne vollständigen Austausch
    // transaktional persistiert werden.
    let mut cleared = loaded.clone();
    for highlight in &mut cleared.highlights {
        if highlight.id == 1 {
            highlight.rule_id = None;
        }
    }
    manager.save_season(&cleared).unwrap();
    manager
        .apply_rule_assignments(&[RuleReassignment {
            highlight_id: 1,
            rule_id: Some(4),
            retained_price_per_payer_cents: None,
            retained_rule_id: None,
            retained_range_min: None,
            retained_range_max: None,
            retained_category: None,
            retained_at: None,
        }])
        .unwrap();
    let loaded = manager.load_season().unwrap();
    assert_eq!(
        loaded
            .highlights
            .iter()
            .find(|highlight| highlight.id == 1)
            .unwrap()
            .rule_id,
        Some(4)
    );
}

// ---------------------------------------------------------------------------
// 9b. Preisregel löschen und bisherige Preise beibehalten
// ---------------------------------------------------------------------------

#[test]
fn deleting_a_rule_and_keeping_prices_persists_retained_snapshots() {
    let directory = TempDirectory::new();
    let path = directory.path("regel-preise-behalten.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Testmannschaft",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.save_season(&sample_season()).unwrap();

    let retained_at = "2026-12-08T10:00:00.000Z".to_string();
    let outcome = manager
        .delete_price_rule(
            1,
            RuleDeletionStrategy::KeepPrices,
            &[1, 4],
            &[
                RuleReassignment {
                    highlight_id: 1,
                    rule_id: None,
                    retained_price_per_payer_cents: Some(100),
                    retained_rule_id: Some(1),
                    retained_range_min: Some(171),
                    retained_range_max: Some(180),
                    retained_category: Some(Category::Highscore),
                    retained_at: Some(retained_at.clone()),
                },
                RuleReassignment {
                    highlight_id: 4,
                    rule_id: None,
                    retained_price_per_payer_cents: Some(100),
                    retained_rule_id: Some(1),
                    retained_range_min: Some(171),
                    retained_range_max: Some(180),
                    retained_category: Some(Category::Highscore),
                    retained_at: Some(retained_at.clone()),
                },
            ],
        )
        .unwrap();

    assert_eq!(outcome.affected_highlight_ids, vec![1, 4]);
    assert!(outcome.deleted_highlight_ids.is_empty());

    let season = manager.load_season().unwrap();
    assert!(season.price_rules.iter().all(|rule| rule.id != 1));
    for highlight_id in [1, 4] {
        let highlight = season
            .highlights
            .iter()
            .find(|highlight| highlight.id == highlight_id)
            .unwrap();
        assert_eq!(highlight.rule_id, None);
        assert_eq!(highlight.retained_price_per_payer_cents, Some(100));
        assert_eq!(highlight.retained_rule_id, Some(1));
        assert_eq!(highlight.retained_range_min, Some(171));
        assert_eq!(highlight.retained_range_max, Some(180));
        assert_eq!(highlight.retained_category, Some(Category::Highscore));
        assert_eq!(
            highlight.retained_at.as_deref(),
            Some("2026-12-08T10:00:00.000Z")
        );
    }
}

#[test]
fn deleting_a_rule_and_keeping_highlights_clears_existing_retained_prices() {
    let directory = TempDirectory::new();
    let path = directory.path("regel-behalten-clears.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Testmannschaft",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();

    let mut season = sample_season();
    let highlight = season
        .highlights
        .iter_mut()
        .find(|highlight| highlight.id == 1)
        .unwrap();
    highlight.retained_price_per_payer_cents = Some(100);
    highlight.retained_rule_id = Some(1);
    highlight.retained_range_min = Some(171);
    highlight.retained_range_max = Some(180);
    highlight.retained_category = Some(Category::Highscore);
    highlight.retained_at = Some("2026-12-08T10:00:00.000Z".to_string());
    manager.save_season(&season).unwrap();

    manager
        .delete_price_rule(
            1,
            RuleDeletionStrategy::KeepHighlights,
            &[1, 4],
            &[
                RuleReassignment {
                    highlight_id: 1,
                    rule_id: None,
                    retained_price_per_payer_cents: None,
                    retained_rule_id: None,
                    retained_range_min: None,
                    retained_range_max: None,
                    retained_category: None,
                    retained_at: None,
                },
                RuleReassignment {
                    highlight_id: 4,
                    rule_id: None,
                    retained_price_per_payer_cents: None,
                    retained_rule_id: None,
                    retained_range_min: None,
                    retained_range_max: None,
                    retained_category: None,
                    retained_at: None,
                },
            ],
        )
        .unwrap();

    let loaded = manager.load_season().unwrap();
    let highlight = loaded
        .highlights
        .iter()
        .find(|highlight| highlight.id == 1)
        .unwrap();
    assert_eq!(highlight.rule_id, None);
    assert_eq!(highlight.retained_price_per_payer_cents, None);
    assert_eq!(highlight.retained_rule_id, None);
    assert_eq!(highlight.retained_range_min, None);
    assert_eq!(highlight.retained_range_max, None);
    assert_eq!(highlight.retained_category, None);
    assert_eq!(highlight.retained_at, None);
}

// ---------------------------------------------------------------------------
// 10. Preisregel löschen mit „Highlights ebenfalls löschen“
// ---------------------------------------------------------------------------

#[test]
fn deleting_a_rule_and_its_highlights_cascades_throwers() {
    let directory = TempDirectory::new();
    let path = directory.path("regel-loeschen.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Testmannschaft",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.save_season(&sample_season()).unwrap();

    let outcome = manager
        .delete_price_rule(2, RuleDeletionStrategy::DeleteHighlights, &[2, 3], &[])
        .unwrap();

    assert_eq!(outcome.affected_highlight_ids, vec![2, 3]);
    assert_eq!(outcome.deleted_highlight_ids, vec![2, 3]);

    let season = manager.load_season().unwrap();
    assert!(season.price_rules.iter().all(|rule| rule.id != 2));
    assert!(season
        .highlights
        .iter()
        .all(|highlight| highlight.id != 2 && highlight.id != 3));
    assert!(season.highlights.iter().any(|highlight| highlight.id == 1));

    manager.close();
    let connection = raw_connection(&path);
    let deleted_throwers: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM highlight_event_thrower
             WHERE highlight_event_id IN (2, 3)",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(deleted_throwers, 0);
    let remaining_throwers: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM highlight_event_thrower WHERE highlight_event_id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(remaining_throwers, 1);
}

// ---------------------------------------------------------------------------
// Zusätzliche Sicherheits- und Strukturtests
// ---------------------------------------------------------------------------

#[test]
fn existing_profile_is_not_overwritten_without_confirmation() {
    let directory = TempDirectory::new();
    let path = directory.path("vorhanden.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Original",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();

    assert!(matches!(
        manager.create(
            &path,
            "Ohne Bestätigung",
            None,
            DoubleBillingMode::ExemptBoth,
            false
        ),
        Err(PersistenceError::AnotherProfileOpen(_))
    ));
    manager.close();

    assert!(matches!(
        manager.create(
            &path,
            "Ohne Bestätigung",
            None,
            DoubleBillingMode::ExemptBoth,
            false
        ),
        Err(PersistenceError::ProfileAlreadyExists(_))
    ));

    manager
        .create(&path, "Ersetzt", None, DoubleBillingMode::HalfEach, true)
        .unwrap();
    assert_eq!(
        manager.load_season().unwrap().profile.profile_name,
        "Ersetzt"
    );

    let backups = fs::read_dir(&directory.path)
        .unwrap()
        .filter_map(|entry| entry.ok())
        .filter(|entry| entry.file_name().to_string_lossy().contains(".backup-"))
        .count();
    assert_eq!(backups, 1);
}

#[test]
fn backup_helper_copies_the_profile_without_changing_the_original() {
    let directory = TempDirectory::new();
    let path = directory.path("sicherung.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Sicherung",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.close();

    let original = fs::read(&path).unwrap();
    let backup = create_backup(&path).unwrap();
    assert!(backup.exists());
    assert_eq!(fs::read(&backup).unwrap(), original);

    fs::write(&path, b"veraendert").unwrap();
    assert_eq!(fs::read(&backup).unwrap(), original);
}

#[test]
fn rule_deletion_is_atomic_when_recalculation_is_invalid() {
    let directory = TempDirectory::new();
    let path = directory.path("atomar.hkc");
    let mut manager = create_manager();
    manager
        .create(
            &path,
            "Testmannschaft",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
        )
        .unwrap();
    manager.save_season(&sample_season()).unwrap();

    let result = manager.delete_price_rule(
        1,
        RuleDeletionStrategy::KeepHighlights,
        &[1],
        &[RuleReassignment {
            highlight_id: 1,
            rule_id: Some(999),
            retained_price_per_payer_cents: None,
            retained_rule_id: None,
            retained_range_min: None,
            retained_range_max: None,
            retained_category: None,
            retained_at: None,
        }],
    );
    assert!(result.is_err());

    let season = manager.load_season().unwrap();
    assert!(season.price_rules.iter().any(|rule| rule.id == 1));
    assert_eq!(
        season
            .highlights
            .iter()
            .find(|highlight| highlight.id == 1)
            .unwrap()
            .rule_id,
        Some(1)
    );
}

#[test]
fn schema_has_no_payment_audit_status_or_price_snapshot_structures() {
    let directory = TempDirectory::new();
    let path = directory.path("struktur.hkc");
    let mut manager = create_manager();
    manager
        .create(&path, "Test", None, DoubleBillingMode::ExemptBoth, false)
        .unwrap();
    manager.close();

    let connection = raw_connection(&path);
    let tables: Vec<String> = {
        let mut statement = connection
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
            .unwrap();
        statement
            .query_map([], |row| row.get::<_, String>(0))
            .unwrap()
            .collect::<Result<Vec<_>, _>>()
            .unwrap()
    };
    for forbidden in ["payment", "audit", "price_snapshot", "highlight_price"] {
        assert!(
            !tables
                .iter()
                .any(|table| table.to_lowercase().contains(forbidden)),
            "verbotene Tabelle gefunden: {forbidden}"
        );
    }

    let game_day_columns: Vec<String> = {
        let mut statement = connection.prepare("PRAGMA table_info(game_day)").unwrap();
        statement
            .query_map([], |row| row.get::<_, String>(1))
            .unwrap()
            .collect::<Result<Vec<_>, _>>()
            .unwrap()
    };
    assert!(!game_day_columns.iter().any(|column| column == "status"));

    let highlight_columns: Vec<String> = {
        let mut statement = connection
            .prepare("PRAGMA table_info(highlight_event)")
            .unwrap();
        statement
            .query_map([], |row| row.get::<_, String>(1))
            .unwrap()
            .collect::<Result<Vec<_>, _>>()
            .unwrap()
    };
    // Preis-Momentaufnahmen sind ausschließlich über die bewusst benannten
    // `retained_*`-Felder erlaubt; weitere Preis-Snapshot-Strukturen nicht.
    assert!(!highlight_columns
        .iter()
        .any(|column| { column.contains("price") && column != "retained_price_per_payer_cents" }));
    assert!(highlight_columns.iter().any(|column| column == "rule_id"));
    for retained in [
        "retained_price_per_payer_cents",
        "retained_rule_id",
        "retained_range_min",
        "retained_range_max",
        "retained_category",
        "retained_at",
    ] {
        assert!(
            highlight_columns.iter().any(|column| column == retained),
            "fehlende Spalte: {retained}"
        );
    }

    // Werfer dürfen nach dem Löschen eines Mitglieds ohne Mitgliedsbezug
    // bestehen bleiben.
    let thrower_columns: Vec<(String, bool)> = {
        let mut statement = connection
            .prepare("PRAGMA table_info(highlight_event_thrower)")
            .unwrap();
        statement
            .query_map([], |row| {
                Ok((row.get::<_, String>(1)?, row.get::<_, bool>(3)?))
            })
            .unwrap()
            .collect::<Result<Vec<_>, _>>()
            .unwrap()
    };
    assert!(thrower_columns
        .iter()
        .any(|(name, not_null)| name == "member_id" && !not_null));
}

// ---------------------------------------------------------------------------
// Migration von Schema 1 auf 2: Bestandsdaten, historische Werfer und
// beibehaltene Preise
// ---------------------------------------------------------------------------

#[test]
fn migration_from_v1_preserves_data_and_allows_detached_throwers_and_retained_prices() {
    let directory = TempDirectory::new();
    let path = directory.path("bestand-v1.hkc");

    // Echte Schema-1-Datei mit Bestandsdaten anlegen.
    {
        let connection = Connection::open(&path).unwrap();
        connection.execute_batch(MIGRATIONS[0].1).unwrap();
        connection
            .execute(
                "INSERT INTO app_meta
                    (id, application_id, schema_version, app_version, created_at)
                 VALUES (1, ?1, 1, '1.0.0', ?2)",
                params![APPLICATION_ID, CREATED_AT],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO team_profile
                    (id, profile_name, season_label, currency,
                     default_double_billing_mode, created_at, updated_at)
                 VALUES (1, 'Altmannschaft', '2025/26', 'EUR', 'exempt_both', ?1, ?1)",
                [CREATED_AT],
            )
            .unwrap();
        for (id, name) in [(1, "Alice"), (2, "Bob")] {
            connection
                .execute(
                    "INSERT INTO member
                        (id, display_name, status, archive_option, created_at,
                         archived_at, reactivated_at, notes)
                     VALUES (?1, ?2, 'active', NULL, ?3, NULL, NULL, NULL)",
                    params![id, name, CREATED_AT],
                )
                .unwrap();
        }
        connection
            .execute(
                "INSERT INTO game_day
                    (id, position, name, date, opponent, venue_type, start_time,
                     note, double_billing_mode, created_at, updated_at)
                 VALUES (1, 1, 'Spieltag 1', NULL, NULL, NULL, NULL, NULL,
                         'exempt_both', ?1, ?1)",
                [CREATED_AT],
            )
            .unwrap();
        for (member_id, name) in [(1, "Alice"), (2, "Bob")] {
            connection
                .execute(
                    "INSERT INTO game_day_member
                        (game_day_id, member_id, is_liable, display_name_snapshot, created_at)
                     VALUES (1, ?1, 1, ?2, ?3)",
                    params![member_id, name, CREATED_AT],
                )
                .unwrap();
        }
        connection
            .execute(
                "INSERT INTO highlight_rule
                    (id, category, range_min, range_max, price_per_payer_cents,
                     active, created_at, updated_at)
                 VALUES (1, 'shortleg', 15, 17, 50, 1, ?1, ?1)",
                [CREATED_AT],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO highlight_event
                    (id, game_day_id, category, numeric_value, rule_id,
                     event_type, created_at, updated_at)
                 VALUES (1, 1, 'shortleg', 16, 1, 'double', ?1, ?1)",
                [CREATED_AT],
            )
            .unwrap();
        for (member_id, order, name) in [(1, 1, "Alice"), (2, 2, "Bob")] {
            connection
                .execute(
                    "INSERT INTO highlight_event_thrower
                        (highlight_event_id, member_id, thrower_order, display_name_snapshot)
                     VALUES (1, ?1, ?2, ?3)",
                    params![member_id, order, name],
                )
                .unwrap();
        }
    }

    let mut manager = create_manager();
    manager.open(&path).unwrap();

    let migrated = manager.load_season().unwrap();
    assert_eq!(migrated.profile.profile_name, "Altmannschaft");
    assert_eq!(migrated.highlights.len(), 1);
    let migrated_event = &migrated.highlights[0];
    assert_eq!(migrated_event.throwers.len(), 2);
    assert_eq!(migrated_event.throwers[0].member_id, Some(1));
    assert_eq!(migrated_event.throwers[1].member_id, Some(2));
    assert_eq!(migrated_event.retained_price_per_payer_cents, None);
    assert_eq!(migrated_event.retained_category, None);

    manager.close();
    let connection = raw_connection(&path);
    let schema_version: i64 = connection
        .query_row(
            "SELECT schema_version FROM app_meta WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(schema_version, 2);
    let user_version: i64 = connection
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .unwrap();
    assert_eq!(user_version, 2);
    drop(connection);

    let backups = fs::read_dir(&directory.path)
        .unwrap()
        .filter_map(|entry| entry.ok())
        .filter(|entry| entry.file_name().to_string_lossy().contains(".backup-"))
        .count();
    assert_eq!(backups, 1);

    // Mitglied löschen, Highlights behalten: Der Werfer bleibt mit
    // historischem Namen bestehen, verliert aber den Mitgliedsbezug.
    manager.open(&path).unwrap();
    let mut season = manager.load_season().unwrap();
    season.members.retain(|member| member.id != 2);
    season
        .game_day_members
        .retain(|snapshot| snapshot.member_id != 2);
    let highlight = &mut season.highlights[0];
    for thrower in &mut highlight.throwers {
        if thrower.member_id == Some(2) {
            thrower.member_id = None;
        }
    }
    highlight.retained_price_per_payer_cents = Some(50);
    highlight.retained_rule_id = Some(1);
    highlight.retained_range_min = Some(15);
    highlight.retained_range_max = Some(17);
    highlight.retained_category = Some(Category::Shortleg);
    highlight.retained_at = Some(UPDATED_AT.to_string());
    manager.save_season(&season).unwrap();

    let reloaded = manager.load_season().unwrap();
    assert_eq!(reloaded, season);
    let reloaded_event = &reloaded.highlights[0];
    assert_eq!(reloaded_event.throwers[0].member_id, Some(1));
    assert_eq!(reloaded_event.throwers[1].member_id, None);
    assert_eq!(reloaded_event.throwers[1].display_name_snapshot, "Bob");
    assert_eq!(reloaded_event.retained_price_per_payer_cents, Some(50));
    assert_eq!(reloaded_event.retained_rule_id, Some(1));
    assert_eq!(reloaded_event.retained_range_min, Some(15));
    assert_eq!(reloaded_event.retained_range_max, Some(17));
    assert_eq!(reloaded_event.retained_category, Some(Category::Shortleg));
    assert_eq!(reloaded_event.retained_at.as_deref(), Some(UPDATED_AT));

    // Auch zwei gelöschte Werfer (Doppel-Shortleg) bleiben erhalten.
    let mut both_detached = reloaded.clone();
    for thrower in &mut both_detached.highlights[0].throwers {
        thrower.member_id = None;
    }
    both_detached
        .game_day_members
        .retain(|snapshot| snapshot.member_id != 1);
    both_detached.members.clear();
    manager.save_season(&both_detached).unwrap();
    let reloaded = manager.load_season().unwrap();
    assert_eq!(reloaded.highlights[0].throwers.len(), 2);
    assert!(reloaded.highlights[0]
        .throwers
        .iter()
        .all(|thrower| thrower.member_id.is_none()));
    assert_eq!(
        reloaded.highlights[0].throwers[0].display_name_snapshot,
        "Alice"
    );
    assert_eq!(
        reloaded.highlights[0].throwers[1].display_name_snapshot,
        "Bob"
    );
}
