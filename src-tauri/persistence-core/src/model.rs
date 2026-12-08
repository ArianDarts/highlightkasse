use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::error::PersistenceError;

// ---------------------------------------------------------------------------
// Aufzählungen
// ---------------------------------------------------------------------------

macro_rules! sql_enum {
    ($ty:ty) => {
        impl rusqlite::types::ToSql for $ty {
            fn to_sql(&self) -> rusqlite::Result<rusqlite::types::ToSqlOutput<'_>> {
                Ok(rusqlite::types::ToSqlOutput::Owned(
                    rusqlite::types::Value::Text(self.as_db().to_string()),
                ))
            }
        }

        impl rusqlite::types::FromSql for $ty {
            fn column_result(
                value: rusqlite::types::ValueRef<'_>,
            ) -> rusqlite::types::FromSqlResult<Self> {
                let text = value.as_str()?;
                <$ty>::from_db(text)
                    .map_err(|error| rusqlite::types::FromSqlError::Other(Box::new(error)))
            }
        }
    };
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Category {
    Highscore,
    Highfinish,
    Shortleg,
}

impl Category {
    pub fn as_db(self) -> &'static str {
        match self {
            Self::Highscore => "highscore",
            Self::Highfinish => "highfinish",
            Self::Shortleg => "shortleg",
        }
    }

    pub fn from_db(value: &str) -> Result<Self, PersistenceError> {
        match value {
            "highscore" => Ok(Self::Highscore),
            "highfinish" => Ok(Self::Highfinish),
            "shortleg" => Ok(Self::Shortleg),
            other => Err(PersistenceError::InvalidData(format!(
                "Unbekannte Highlight-Kategorie „{other}“."
            ))),
        }
    }
}

sql_enum!(Category);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EventType {
    Single,
    Double,
}

impl EventType {
    pub fn as_db(self) -> &'static str {
        match self {
            Self::Single => "single",
            Self::Double => "double",
        }
    }

    pub fn from_db(value: &str) -> Result<Self, PersistenceError> {
        match value {
            "single" => Ok(Self::Single),
            "double" => Ok(Self::Double),
            other => Err(PersistenceError::InvalidData(format!(
                "Unbekannter Ereignistyp „{other}“."
            ))),
        }
    }
}

sql_enum!(EventType);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DoubleBillingMode {
    ExemptBoth,
    HalfEach,
}

impl DoubleBillingMode {
    pub fn as_db(self) -> &'static str {
        match self {
            Self::ExemptBoth => "exempt_both",
            Self::HalfEach => "half_each",
        }
    }

    pub fn from_db(value: &str) -> Result<Self, PersistenceError> {
        match value {
            "exempt_both" => Ok(Self::ExemptBoth),
            "half_each" => Ok(Self::HalfEach),
            other => Err(PersistenceError::InvalidData(format!(
                "Unbekannte Abrechnungsoption „{other}“."
            ))),
        }
    }
}

sql_enum!(DoubleBillingMode);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ArchiveOption {
    #[serde(rename = "A")]
    A,
    #[serde(rename = "B")]
    B,
}

impl ArchiveOption {
    pub fn as_db(self) -> &'static str {
        match self {
            Self::A => "A",
            Self::B => "B",
        }
    }

    pub fn from_db(value: &str) -> Result<Self, PersistenceError> {
        match value {
            "A" => Ok(Self::A),
            "B" => Ok(Self::B),
            other => Err(PersistenceError::InvalidData(format!(
                "Unbekannte Austrittsoption „{other}“."
            ))),
        }
    }
}

sql_enum!(ArchiveOption);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MemberStatus {
    Active,
    Archived,
}

impl MemberStatus {
    pub fn as_db(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Archived => "archived",
        }
    }

    pub fn from_db(value: &str) -> Result<Self, PersistenceError> {
        match value {
            "active" => Ok(Self::Active),
            "archived" => Ok(Self::Archived),
            other => Err(PersistenceError::InvalidData(format!(
                "Unbekannter Mitgliedsstatus „{other}“."
            ))),
        }
    }
}

sql_enum!(MemberStatus);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VenueType {
    Home,
    Away,
}

impl VenueType {
    pub fn as_db(self) -> &'static str {
        match self {
            Self::Home => "home",
            Self::Away => "away",
        }
    }

    pub fn from_db(value: &str) -> Result<Self, PersistenceError> {
        match value {
            "home" => Ok(Self::Home),
            "away" => Ok(Self::Away),
            other => Err(PersistenceError::InvalidData(format!(
                "Unbekannter Spielorttyp „{other}“."
            ))),
        }
    }
}

sql_enum!(VenueType);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RuleDeletionStrategy {
    #[serde(rename = "delete-highlights")]
    DeleteHighlights,
    #[serde(rename = "keep-highlights")]
    KeepHighlights,
    #[serde(rename = "keep-prices")]
    KeepPrices,
}

// ---------------------------------------------------------------------------
// Tabellen
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMeta {
    pub application_id: String,
    pub schema_version: i64,
    pub app_version: String,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamProfile {
    pub id: i64,
    pub profile_name: String,
    pub season_label: Option<String>,
    pub currency: String,
    pub default_double_billing_mode: DoubleBillingMode,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Member {
    pub id: i64,
    pub display_name: String,
    pub status: MemberStatus,
    pub archive_option: Option<ArchiveOption>,
    pub archived_at: Option<String>,
    pub reactivated_at: Option<String>,
    pub created_at: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameDay {
    pub id: i64,
    pub position: i64,
    pub name: String,
    pub date: Option<String>,
    pub opponent: Option<String>,
    pub venue_type: Option<VenueType>,
    pub start_time: Option<String>,
    pub note: Option<String>,
    pub double_billing_mode: DoubleBillingMode,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameDayMember {
    pub game_day_id: i64,
    pub member_id: i64,
    pub is_liable: bool,
    pub display_name_snapshot: String,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PriceRule {
    pub id: i64,
    pub category: Category,
    pub range_min: i64,
    pub range_max: i64,
    pub price_per_payer_cents: i64,
    pub active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Thrower {
    /// `None`, wenn das zugehörige Mitglied gelöscht wurde. Der historische
    /// Name bleibt über `display_name_snapshot` erhalten.
    pub member_id: Option<i64>,
    pub thrower_order: i64,
    pub display_name_snapshot: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HighlightEvent {
    pub id: i64,
    pub game_day_id: i64,
    pub category: Category,
    pub numeric_value: i64,
    pub rule_id: Option<i64>,
    pub event_type: EventType,
    #[serde(default)]
    pub throwers: Vec<Thrower>,
    /// Beibehaltene Preiszuordnung und Preis in Cent. Diese Werte bleiben
    /// gültig, wenn die ursprüngliche Regel später geändert oder gelöscht wird.
    #[serde(default)]
    pub retained_price_per_payer_cents: Option<i64>,
    #[serde(default)]
    pub retained_rule_id: Option<i64>,
    #[serde(default)]
    pub retained_range_min: Option<i64>,
    #[serde(default)]
    pub retained_range_max: Option<i64>,
    #[serde(default)]
    pub retained_category: Option<Category>,
    #[serde(default)]
    pub retained_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// Vollständiger, portabler Inhalt einer `.hkc`-Datei.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SeasonSnapshot {
    pub profile: TeamProfile,
    #[serde(default)]
    pub members: Vec<Member>,
    #[serde(default)]
    pub game_days: Vec<GameDay>,
    #[serde(default)]
    pub game_day_members: Vec<GameDayMember>,
    #[serde(default)]
    pub price_rules: Vec<PriceRule>,
    #[serde(default)]
    pub highlights: Vec<HighlightEvent>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileInfo {
    pub path: String,
    pub meta: AppMeta,
    pub profile_name: String,
    pub season_label: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleReassignment {
    pub highlight_id: i64,
    pub rule_id: Option<i64>,
    /// Beibehaltene Preis-Momentaufnahme (`keep-prices`). Bei
    /// `keep-highlights` bleiben die Felder leer und werden als `NULL`
    /// geschrieben.
    #[serde(default)]
    pub retained_price_per_payer_cents: Option<i64>,
    #[serde(default)]
    pub retained_rule_id: Option<i64>,
    #[serde(default)]
    pub retained_range_min: Option<i64>,
    #[serde(default)]
    pub retained_range_max: Option<i64>,
    #[serde(default)]
    pub retained_category: Option<Category>,
    #[serde(default)]
    pub retained_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleDeletionOutcome {
    pub affected_highlight_ids: Vec<i64>,
    pub deleted_highlight_ids: Vec<i64>,
}

// ---------------------------------------------------------------------------
// Laufzeitvalidierung an der Persistenzgrenze
// ---------------------------------------------------------------------------

fn require(condition: bool, message: impl Into<String>) -> Result<(), PersistenceError> {
    if condition {
        Ok(())
    } else {
        Err(PersistenceError::InvalidData(message.into()))
    }
}

/// Prüft strukturelle Invarianten, bevor ein vollständiger Saisonstand
/// transaktional geschrieben wird. Fachliche Preisberechnung findet hier
/// bewusst nicht statt; sie bleibt in der TypeScript-Domain.
pub fn validate_season(season: &SeasonSnapshot) -> Result<(), PersistenceError> {
    require(season.profile.id == 1, "Die Profil-ID muss 1 sein.")?;
    require(
        season.profile.currency == "EUR",
        "In Version 1 ist ausschließlich EUR erlaubt.",
    )?;
    require(
        !season.profile.profile_name.trim().is_empty(),
        "Der Profilname ist Pflicht.",
    )?;

    let mut member_ids = HashSet::new();
    for member in &season.members {
        require(member.id > 0, "Mitglieds-IDs müssen positiv sein.")?;
        require(
            member_ids.insert(member.id),
            format!("Die Mitglieds-ID {} ist doppelt vorhanden.", member.id),
        )?;
        require(
            !member.display_name.trim().is_empty(),
            "Der Mitgliedsname ist Pflicht.",
        )?;
        if member.status == MemberStatus::Archived {
            require(
                member.archive_option.is_some(),
                format!(
                    "Das archivierte Mitglied {} benötigt eine Austrittsoption.",
                    member.id
                ),
            )?;
        }
    }

    let mut game_day_ids = HashSet::new();
    let mut positions = HashSet::new();
    for game_day in &season.game_days {
        require(game_day.id > 0, "Spieltags-IDs müssen positiv sein.")?;
        require(
            game_day_ids.insert(game_day.id),
            format!("Die Spieltags-ID {} ist doppelt vorhanden.", game_day.id),
        )?;
        require(
            positions.insert(game_day.position),
            format!(
                "Die Spieltags-Position {} ist doppelt vorhanden.",
                game_day.position
            ),
        )?;
        require(
            game_day.position >= 1,
            "Spieltags-Positionen müssen positiv sein.",
        )?;
        require(
            !game_day.name.trim().is_empty(),
            "Der Spieltagsname ist Pflicht.",
        )?;
    }

    let mut rule_ids = HashSet::new();
    for rule in &season.price_rules {
        require(rule.id > 0, "Regel-IDs müssen positiv sein.")?;
        require(
            rule_ids.insert(rule.id),
            format!("Die Regel-ID {} ist doppelt vorhanden.", rule.id),
        )?;
        require(
            rule.range_min >= 0,
            "Regel-Untergrenzen dürfen nicht negativ sein.",
        )?;
        require(
            rule.range_max >= rule.range_min,
            "Die Regel-Obergrenze darf nicht kleiner als die Untergrenze sein.",
        )?;
        require(
            rule.price_per_payer_cents >= 0,
            "Preise dürfen nicht negativ sein.",
        )?;
    }

    let mut snapshot_keys = HashSet::new();
    for snapshot in &season.game_day_members {
        require(
            game_day_ids.contains(&snapshot.game_day_id),
            format!(
                "Der Spieltag-Snapshot verweist auf den unbekannten Spieltag {}.",
                snapshot.game_day_id
            ),
        )?;
        require(
            member_ids.contains(&snapshot.member_id),
            format!(
                "Der Spieltag-Snapshot verweist auf das unbekannte Mitglied {}.",
                snapshot.member_id
            ),
        )?;
        require(
            snapshot_keys.insert((snapshot.game_day_id, snapshot.member_id)),
            "Ein Mitglied darf pro Spieltag nur einmal im Snapshot stehen.",
        )?;
        require(
            !snapshot.display_name_snapshot.trim().is_empty(),
            "Der Namens-Snapshot im Spieltag ist Pflicht.",
        )?;
    }

    let mut highlight_ids = HashSet::new();
    for highlight in &season.highlights {
        require(highlight.id > 0, "Highlight-IDs müssen positiv sein.")?;
        require(
            highlight_ids.insert(highlight.id),
            format!("Die Highlight-ID {} ist doppelt vorhanden.", highlight.id),
        )?;
        require(
            game_day_ids.contains(&highlight.game_day_id),
            format!(
                "Das Highlight {} verweist auf den unbekannten Spieltag {}.",
                highlight.id, highlight.game_day_id
            ),
        )?;
        require(
            highlight.numeric_value >= 0,
            "Highlight-Werte dürfen nicht negativ sein.",
        )?;
        if let Some(rule_id) = highlight.rule_id {
            require(
                rule_ids.contains(&rule_id),
                format!(
                    "Das Highlight {} verweist auf die unbekannte Regel {}.",
                    highlight.id, rule_id
                ),
            )?;
        }
        require(
            !(highlight.event_type == EventType::Double
                && highlight.category != Category::Shortleg),
            "Nur Shortlegs dürfen als Doppel-Highlight gespeichert werden.",
        )?;

        if let Some(price) = highlight.retained_price_per_payer_cents {
            require(price >= 0, "Beibehaltene Preise dürfen nicht negativ sein.")?;
        }
        if let (Some(min), Some(max)) = (highlight.retained_range_min, highlight.retained_range_max)
        {
            require(
                min >= 0,
                "Beibehaltene Regel-Untergrenzen dürfen nicht negativ sein.",
            )?;
            require(
                max >= min,
                "Die beibehaltene Regel-Obergrenze darf nicht kleiner als die Untergrenze sein.",
            )?;
        }

        let expected = match highlight.event_type {
            EventType::Single => 1,
            EventType::Double => 2,
        };
        require(
            highlight.throwers.len() == expected,
            format!(
                "Das Highlight {} muss genau {} Werfer besitzen.",
                highlight.id, expected
            ),
        )?;

        let mut thrower_members = HashSet::new();
        let mut thrower_orders = HashSet::new();
        for thrower in &highlight.throwers {
            if let Some(member_id) = thrower.member_id {
                require(
                    member_ids.contains(&member_id),
                    format!(
                        "Das Highlight {} verweist auf das unbekannte Mitglied {}.",
                        highlight.id, member_id
                    ),
                )?;
                require(
                    thrower_members.insert(member_id),
                    "Derselbe Spieler darf nicht beide Werferpositionen belegen.",
                )?;
            }
            require(
                thrower.thrower_order == 1 || thrower.thrower_order == 2,
                "Die Werferposition muss 1 oder 2 sein.",
            )?;
            require(
                thrower_orders.insert(thrower.thrower_order),
                "Jede Werferposition darf nur einmal belegt sein.",
            )?;
            require(
                !thrower.display_name_snapshot.trim().is_empty(),
                "Der Werfer-Namens-Snapshot ist Pflicht.",
            )?;
        }
    }

    Ok(())
}
