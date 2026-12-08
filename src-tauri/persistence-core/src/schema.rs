//! Versioniertes SQLite-Schema.
//!
//! Jede Änderung am Schema erhält eine neue Migrationsnummer. Migrationen
//! werden ausschließlich vorwärts ausgeführt und laufen in einer Transaktion.
//! Vor einer Migration wird – soweit technisch möglich – eine Sicherungskopie
//! der Profildatei angelegt.

/// Kennung im `AppMeta`-Datensatz.
pub const APPLICATION_ID: &str = "de.highlightkasse.hkc";

/// Numerische Kennung im SQLite-Dateikopf ("HKC1").
pub const SQLITE_APPLICATION_ID: i64 = 0x484B_4331;

/// Aktuelle Schema-Version.
pub const CURRENT_SCHEMA_VERSION: i64 = 2;

const MIGRATION_V1: &str = r#"
CREATE TABLE app_meta (
    id              INTEGER PRIMARY KEY CHECK (id = 1),
    application_id  TEXT    NOT NULL,
    schema_version  INTEGER NOT NULL CHECK (schema_version >= 1),
    app_version     TEXT    NOT NULL,
    created_at      TEXT    NOT NULL
);

CREATE TABLE team_profile (
    id                          INTEGER PRIMARY KEY CHECK (id = 1),
    profile_name                TEXT    NOT NULL CHECK (length(trim(profile_name)) > 0),
    season_label                TEXT,
    currency                    TEXT    NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
    default_double_billing_mode TEXT    NOT NULL DEFAULT 'exempt_both'
                                        CHECK (default_double_billing_mode IN ('exempt_both', 'half_each')),
    created_at                  TEXT    NOT NULL,
    updated_at                  TEXT    NOT NULL
);

CREATE TABLE member (
    id              INTEGER PRIMARY KEY,
    display_name    TEXT    NOT NULL CHECK (length(trim(display_name)) > 0),
    status          TEXT    NOT NULL CHECK (status IN ('active', 'archived')),
    archive_option  TEXT             CHECK (archive_option IS NULL OR archive_option IN ('A', 'B')),
    created_at      TEXT    NOT NULL,
    archived_at     TEXT,
    reactivated_at  TEXT,
    notes           TEXT,
    CHECK (status = 'active' OR archive_option IS NOT NULL)
);

CREATE TABLE game_day (
    id                  INTEGER PRIMARY KEY,
    position            INTEGER NOT NULL UNIQUE CHECK (position >= 1),
    name                TEXT    NOT NULL CHECK (length(trim(name)) > 0),
    date                TEXT,
    opponent            TEXT,
    venue_type          TEXT             CHECK (venue_type IS NULL OR venue_type IN ('home', 'away')),
    start_time          TEXT,
    note                TEXT,
    double_billing_mode TEXT    NOT NULL CHECK (double_billing_mode IN ('exempt_both', 'half_each')),
    created_at          TEXT    NOT NULL,
    updated_at          TEXT    NOT NULL
);

CREATE TABLE game_day_member (
    game_day_id            INTEGER NOT NULL REFERENCES game_day(id) ON DELETE CASCADE,
    member_id              INTEGER NOT NULL REFERENCES member(id),
    is_liable              INTEGER NOT NULL CHECK (is_liable IN (0, 1)),
    display_name_snapshot  TEXT    NOT NULL CHECK (length(trim(display_name_snapshot)) > 0),
    created_at             TEXT    NOT NULL,
    PRIMARY KEY (game_day_id, member_id)
);

CREATE TABLE highlight_rule (
    id                      INTEGER PRIMARY KEY,
    category                TEXT    NOT NULL CHECK (category IN ('highscore', 'highfinish', 'shortleg')),
    range_min               INTEGER NOT NULL CHECK (range_min >= 0),
    range_max               INTEGER NOT NULL CHECK (range_max >= range_min),
    price_per_payer_cents   INTEGER NOT NULL CHECK (price_per_payer_cents >= 0),
    active                  INTEGER NOT NULL CHECK (active IN (0, 1)),
    created_at              TEXT    NOT NULL,
    updated_at              TEXT    NOT NULL
);

CREATE TABLE highlight_event (
    id              INTEGER PRIMARY KEY,
    game_day_id     INTEGER NOT NULL REFERENCES game_day(id) ON DELETE CASCADE,
    category        TEXT    NOT NULL CHECK (category IN ('highscore', 'highfinish', 'shortleg')),
    numeric_value   INTEGER NOT NULL CHECK (numeric_value >= 0),
    rule_id         INTEGER          REFERENCES highlight_rule(id) ON DELETE SET NULL,
    event_type      TEXT    NOT NULL CHECK (event_type IN ('single', 'double')),
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL,
    CHECK (event_type = 'single' OR category = 'shortleg')
);

CREATE TABLE highlight_event_thrower (
    highlight_event_id     INTEGER NOT NULL REFERENCES highlight_event(id) ON DELETE CASCADE,
    member_id              INTEGER NOT NULL REFERENCES member(id),
    thrower_order          INTEGER NOT NULL CHECK (thrower_order IN (1, 2)),
    display_name_snapshot  TEXT    NOT NULL CHECK (length(trim(display_name_snapshot)) > 0),
    PRIMARY KEY (highlight_event_id, thrower_order),
    UNIQUE (highlight_event_id, member_id)
);

CREATE INDEX idx_game_day_member_member ON game_day_member(member_id);
CREATE INDEX idx_highlight_event_game_day ON highlight_event(game_day_id);
CREATE INDEX idx_highlight_event_rule ON highlight_event(rule_id);
CREATE INDEX idx_highlight_event_thrower_member ON highlight_event_thrower(member_id);

PRAGMA application_id = 1212891953;
PRAGMA user_version = 1;
"#;

/// Schema-Version 2:
///
/// - Werfer dürfen nach dem Löschen eines Mitglieds ohne Mitgliedsbezug
///   bestehen bleiben (`member_id` wird optional). Der historische
///   Namens-Snapshot bleibt unverändert erhalten.
/// - Ein Highlight kann die zum Zeitpunkt der Erfassung gültige
///   Preiszuordnung und den Preis in Cent als Momentaufnahme behalten. Diese
///   Felder sind bewusst unabhängig von `highlight_rule`, damit sie auch nach
///   dem Löschen der ursprünglichen Regel weiter gelten.
const MIGRATION_V2: &str = r#"
ALTER TABLE highlight_event
    ADD COLUMN retained_price_per_payer_cents INTEGER
        CHECK (retained_price_per_payer_cents IS NULL OR retained_price_per_payer_cents >= 0);
ALTER TABLE highlight_event
    ADD COLUMN retained_rule_id INTEGER;
ALTER TABLE highlight_event
    ADD COLUMN retained_range_min INTEGER;
ALTER TABLE highlight_event
    ADD COLUMN retained_range_max INTEGER;
ALTER TABLE highlight_event
    ADD COLUMN retained_category TEXT
        CHECK (retained_category IS NULL OR retained_category IN ('highscore', 'highfinish', 'shortleg'));
ALTER TABLE highlight_event
    ADD COLUMN retained_at TEXT;

CREATE TABLE highlight_event_thrower_v2 (
    highlight_event_id     INTEGER NOT NULL REFERENCES highlight_event(id) ON DELETE CASCADE,
    member_id              INTEGER          REFERENCES member(id),
    thrower_order          INTEGER NOT NULL CHECK (thrower_order IN (1, 2)),
    display_name_snapshot  TEXT    NOT NULL CHECK (length(trim(display_name_snapshot)) > 0),
    PRIMARY KEY (highlight_event_id, thrower_order),
    UNIQUE (highlight_event_id, member_id)
);

INSERT INTO highlight_event_thrower_v2
    (highlight_event_id, member_id, thrower_order, display_name_snapshot)
SELECT highlight_event_id, member_id, thrower_order, display_name_snapshot
FROM highlight_event_thrower;

DROP TABLE highlight_event_thrower;

ALTER TABLE highlight_event_thrower_v2 RENAME TO highlight_event_thrower;

CREATE INDEX idx_highlight_event_thrower_member ON highlight_event_thrower(member_id);

PRAGMA user_version = 2;
"#;

/// Vorwärts-Migrationen als (Zielversion, SQL).
pub const MIGRATIONS: &[(i64, &str)] = &[(1, MIGRATION_V1), (2, MIGRATION_V2)];
