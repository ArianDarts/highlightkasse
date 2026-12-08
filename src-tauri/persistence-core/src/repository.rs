//! SQLite-Repositories für den vollständigen Saisonstand.

use std::collections::HashMap;

use rusqlite::{params, Connection, OptionalExtension, Transaction};

use crate::error::PersistenceError;
use crate::model::{
    validate_season, GameDay, GameDayMember, HighlightEvent, Member, PriceRule,
    RuleDeletionOutcome, RuleDeletionStrategy, RuleReassignment, SeasonSnapshot, TeamProfile,
    Thrower,
};

/// Lädt den vollständigen Inhalt einer Profildatei.
pub fn load_season(connection: &Connection) -> Result<SeasonSnapshot, PersistenceError> {
    let profile = connection
        .query_row(
            "SELECT id, profile_name, season_label, currency,
                    default_double_billing_mode, created_at, updated_at
             FROM team_profile WHERE id = 1",
            [],
            |row| {
                Ok(TeamProfile {
                    id: row.get(0)?,
                    profile_name: row.get(1)?,
                    season_label: row.get(2)?,
                    currency: row.get(3)?,
                    default_double_billing_mode: row.get(4)?,
                    created_at: row.get(5)?,
                    updated_at: row.get(6)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| {
            PersistenceError::InvalidData(
                "Die Profildatei enthält kein Mannschaftsprofil.".to_string(),
            )
        })?;

    let members = {
        let mut statement = connection.prepare(
            "SELECT id, display_name, status, archive_option, archived_at,
                    reactivated_at, created_at, notes
             FROM member ORDER BY id",
        )?;
        let rows = statement
            .query_map([], |row| {
                Ok(Member {
                    id: row.get(0)?,
                    display_name: row.get(1)?,
                    status: row.get(2)?,
                    archive_option: row.get(3)?,
                    archived_at: row.get(4)?,
                    reactivated_at: row.get(5)?,
                    created_at: row.get(6)?,
                    notes: row.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let game_days = {
        let mut statement = connection.prepare(
            "SELECT id, position, name, date, opponent, venue_type, start_time,
                    note, double_billing_mode, created_at, updated_at
             FROM game_day ORDER BY position, id",
        )?;
        let rows = statement
            .query_map([], |row| {
                Ok(GameDay {
                    id: row.get(0)?,
                    position: row.get(1)?,
                    name: row.get(2)?,
                    date: row.get(3)?,
                    opponent: row.get(4)?,
                    venue_type: row.get(5)?,
                    start_time: row.get(6)?,
                    note: row.get(7)?,
                    double_billing_mode: row.get(8)?,
                    created_at: row.get(9)?,
                    updated_at: row.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let game_day_members = {
        let mut statement = connection.prepare(
            "SELECT game_day_id, member_id, is_liable, display_name_snapshot, created_at
             FROM game_day_member ORDER BY game_day_id, member_id",
        )?;
        let rows = statement
            .query_map([], |row| {
                Ok(GameDayMember {
                    game_day_id: row.get(0)?,
                    member_id: row.get(1)?,
                    is_liable: row.get(2)?,
                    display_name_snapshot: row.get(3)?,
                    created_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let price_rules = {
        let mut statement = connection.prepare(
            "SELECT id, category, range_min, range_max, price_per_payer_cents,
                    active, created_at, updated_at
             FROM highlight_rule ORDER BY id",
        )?;
        let rows = statement
            .query_map([], |row| {
                Ok(PriceRule {
                    id: row.get(0)?,
                    category: row.get(1)?,
                    range_min: row.get(2)?,
                    range_max: row.get(3)?,
                    price_per_payer_cents: row.get(4)?,
                    active: row.get(5)?,
                    created_at: row.get(6)?,
                    updated_at: row.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let mut highlights = {
        let mut statement = connection.prepare(
            "SELECT id, game_day_id, category, numeric_value, rule_id,
                    event_type, retained_price_per_payer_cents, retained_rule_id,
                    retained_range_min, retained_range_max, retained_category,
                    retained_at, created_at, updated_at
             FROM highlight_event ORDER BY id",
        )?;
        let rows = statement
            .query_map([], |row| {
                Ok(HighlightEvent {
                    id: row.get(0)?,
                    game_day_id: row.get(1)?,
                    category: row.get(2)?,
                    numeric_value: row.get(3)?,
                    rule_id: row.get(4)?,
                    event_type: row.get(5)?,
                    throwers: Vec::new(),
                    retained_price_per_payer_cents: row.get(6)?,
                    retained_rule_id: row.get(7)?,
                    retained_range_min: row.get(8)?,
                    retained_range_max: row.get(9)?,
                    retained_category: row.get(10)?,
                    retained_at: row.get(11)?,
                    created_at: row.get(12)?,
                    updated_at: row.get(13)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let positions: HashMap<i64, usize> = highlights
        .iter()
        .enumerate()
        .map(|(index, highlight)| (highlight.id, index))
        .collect();

    let throwers = {
        let mut statement = connection.prepare(
            "SELECT highlight_event_id, member_id, thrower_order, display_name_snapshot
             FROM highlight_event_thrower
             ORDER BY highlight_event_id, thrower_order",
        )?;
        let rows = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    Thrower {
                        member_id: row.get(1)?,
                        thrower_order: row.get(2)?,
                        display_name_snapshot: row.get(3)?,
                    },
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    for (highlight_id, thrower) in throwers {
        if let Some(index) = positions.get(&highlight_id) {
            highlights[*index].throwers.push(thrower);
        }
    }

    Ok(SeasonSnapshot {
        profile,
        members,
        game_days,
        game_day_members,
        price_rules,
        highlights,
    })
}

/// Ersetzt den gesamten Saisonstand in einer einzigen Transaktion.
///
/// Der vollständige Austausch ist bewusst idempotent: Bei einem Fehler bleibt
/// der vorherige Stand vollständig erhalten (Rollback). IDs bleiben erhalten,
/// weil sie explizit geschrieben werden.
pub fn replace_season(
    connection: &mut Connection,
    season: &SeasonSnapshot,
    app_version: &str,
) -> Result<(), PersistenceError> {
    validate_season(season)?;

    let transaction = connection.transaction()?;

    transaction.execute_batch(
        "DELETE FROM highlight_event_thrower;
         DELETE FROM highlight_event;
         DELETE FROM game_day_member;
         DELETE FROM game_day;
         DELETE FROM highlight_rule;
         DELETE FROM member;
         DELETE FROM team_profile;",
    )?;

    transaction.execute(
        "INSERT INTO team_profile
            (id, profile_name, season_label, currency,
             default_double_billing_mode, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            season.profile.id,
            season.profile.profile_name,
            season.profile.season_label,
            season.profile.currency,
            season.profile.default_double_billing_mode,
            season.profile.created_at,
            season.profile.updated_at
        ],
    )?;

    for member in &season.members {
        transaction.execute(
            "INSERT INTO member
                (id, display_name, status, archive_option, created_at,
                 archived_at, reactivated_at, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                member.id,
                member.display_name,
                member.status,
                member.archive_option,
                member.created_at,
                member.archived_at,
                member.reactivated_at,
                member.notes
            ],
        )?;
    }

    for rule in &season.price_rules {
        transaction.execute(
            "INSERT INTO highlight_rule
                (id, category, range_min, range_max, price_per_payer_cents,
                 active, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                rule.id,
                rule.category,
                rule.range_min,
                rule.range_max,
                rule.price_per_payer_cents,
                rule.active,
                rule.created_at,
                rule.updated_at
            ],
        )?;
    }

    for game_day in &season.game_days {
        transaction.execute(
            "INSERT INTO game_day
                (id, position, name, date, opponent, venue_type, start_time,
                 note, double_billing_mode, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                game_day.id,
                game_day.position,
                game_day.name,
                game_day.date,
                game_day.opponent,
                game_day.venue_type,
                game_day.start_time,
                game_day.note,
                game_day.double_billing_mode,
                game_day.created_at,
                game_day.updated_at
            ],
        )?;
    }

    for snapshot in &season.game_day_members {
        transaction.execute(
            "INSERT INTO game_day_member
                (game_day_id, member_id, is_liable, display_name_snapshot, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                snapshot.game_day_id,
                snapshot.member_id,
                snapshot.is_liable,
                snapshot.display_name_snapshot,
                snapshot.created_at
            ],
        )?;
    }

    for highlight in &season.highlights {
        transaction.execute(
            "INSERT INTO highlight_event
                (id, game_day_id, category, numeric_value, rule_id,
                 event_type, retained_price_per_payer_cents, retained_rule_id,
                 retained_range_min, retained_range_max, retained_category,
                 retained_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                highlight.id,
                highlight.game_day_id,
                highlight.category,
                highlight.numeric_value,
                highlight.rule_id,
                highlight.event_type,
                highlight.retained_price_per_payer_cents,
                highlight.retained_rule_id,
                highlight.retained_range_min,
                highlight.retained_range_max,
                highlight.retained_category,
                highlight.retained_at,
                highlight.created_at,
                highlight.updated_at
            ],
        )?;

        for thrower in &highlight.throwers {
            transaction.execute(
                "INSERT INTO highlight_event_thrower
                    (highlight_event_id, member_id, thrower_order, display_name_snapshot)
                 VALUES (?1, ?2, ?3, ?4)",
                params![
                    highlight.id,
                    thrower.member_id,
                    thrower.thrower_order,
                    thrower.display_name_snapshot
                ],
            )?;
        }
    }

    transaction.execute(
        "UPDATE app_meta SET app_version = ?1 WHERE id = 1",
        [app_version],
    )?;

    transaction.commit()?;
    Ok(())
}

/// Löscht einen Spieltag endgültig. Snapshots, Highlights und Werferzuordnungen
/// werden über `ON DELETE CASCADE` entfernt. Anschließend werden die
/// verbleibenden Spieltage fortlaufend neu nummeriert.
pub fn delete_game_day(
    connection: &mut Connection,
    game_day_id: i64,
) -> Result<(), PersistenceError> {
    let transaction = connection.transaction()?;

    let exists: i64 = transaction.query_row(
        "SELECT COUNT(*) FROM game_day WHERE id = ?1",
        [game_day_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(PersistenceError::NotFound(format!(
            "Der Spieltag mit der ID {game_day_id} wurde nicht gefunden."
        )));
    }

    transaction.execute("DELETE FROM game_day WHERE id = ?1", [game_day_id])?;

    // Eindeutige Positionen kollidieren beim direkten Heruntersortieren.
    // Ein transaktionaler Offset vermeidet Zwischenkonflikte.
    transaction.execute("UPDATE game_day SET position = position + 1000000", [])?;
    let ordered_ids = {
        let mut statement = transaction.prepare("SELECT id FROM game_day ORDER BY position, id")?;
        let rows = statement
            .query_map([], |row| row.get::<_, i64>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };
    for (index, id) in ordered_ids.iter().enumerate() {
        transaction.execute(
            "UPDATE game_day SET position = ?1 WHERE id = ?2",
            params![(index + 1) as i64, id],
        )?;
    }

    transaction.commit()?;
    Ok(())
}

/// Löscht eine Preisregel gemäß der gewählten Strategie.
///
/// - `delete-highlights`: Die übergebenen betroffenen Highlights werden
///   gelöscht (Werfer kaskadieren), danach die Regel.
/// - `keep-highlights`: Die Regel wird gelöscht; der Fremdschlüssel setzt
///   `rule_id` automatisch auf `NULL`. Anschließend werden die von der
///   Anwendung berechneten Neu-Zuordnungen in derselben Transaktion
///   geschrieben. Beibehaltene Preise werden dabei ausdrücklich geleert.
/// - `keep-prices`: Wie `keep-highlights`, jedoch schreiben die
///   Neu-Zuordnungen die von der Anwendung gelieferte Preis-Momentaufnahme
///   (`retained*`) mit. Die Regel selbst wird gelöscht.
pub fn delete_price_rule(
    connection: &mut Connection,
    rule_id: i64,
    strategy: RuleDeletionStrategy,
    affected_highlight_ids: &[i64],
    reassignments: &[RuleReassignment],
) -> Result<RuleDeletionOutcome, PersistenceError> {
    let transaction = connection.transaction()?;

    let exists: i64 = transaction.query_row(
        "SELECT COUNT(*) FROM highlight_rule WHERE id = ?1",
        [rule_id],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Err(PersistenceError::NotFound(format!(
            "Die Preisregel mit der ID {rule_id} wurde nicht gefunden."
        )));
    }

    let mut affected = affected_highlight_ids.to_vec();
    affected.sort_unstable();
    affected.dedup();

    let deleted_highlight_ids = match strategy {
        RuleDeletionStrategy::DeleteHighlights => {
            for highlight_id in &affected {
                let changed = transaction
                    .execute("DELETE FROM highlight_event WHERE id = ?1", [highlight_id])?;
                if changed == 0 {
                    return Err(PersistenceError::NotFound(format!(
                        "Das Highlight mit der ID {highlight_id} wurde nicht gefunden."
                    )));
                }
            }
            transaction.execute("DELETE FROM highlight_rule WHERE id = ?1", [rule_id])?;
            affected.clone()
        }
        RuleDeletionStrategy::KeepHighlights | RuleDeletionStrategy::KeepPrices => {
            // ON DELETE SET NULL setzt rule_id der betroffenen Highlights.
            transaction.execute("DELETE FROM highlight_rule WHERE id = ?1", [rule_id])?;
            apply_reassignments(&transaction, reassignments)?;
            Vec::new()
        }
    };

    transaction.commit()?;

    Ok(RuleDeletionOutcome {
        affected_highlight_ids: affected,
        deleted_highlight_ids,
    })
}

/// Schreibt Neu-Zuordnungen inklusive einer eventuell vorhandenen
/// Preis-Momentaufnahme. Nicht gesetzte `retained*`-Werte werden als `NULL`
/// geschrieben; dadurch beendet jede vollständige Neuberechnung eine frühere
/// Beibehaltung zuverlässig.
fn apply_reassignments(
    transaction: &Transaction<'_>,
    reassignments: &[RuleReassignment],
) -> Result<(), PersistenceError> {
    for reassignment in reassignments {
        let changed = transaction.execute(
            "UPDATE highlight_event
                SET rule_id = ?1,
                    retained_price_per_payer_cents = ?2,
                    retained_rule_id = ?3,
                    retained_range_min = ?4,
                    retained_range_max = ?5,
                    retained_category = ?6,
                    retained_at = ?7
              WHERE id = ?8",
            params![
                reassignment.rule_id,
                reassignment.retained_price_per_payer_cents,
                reassignment.retained_rule_id,
                reassignment.retained_range_min,
                reassignment.retained_range_max,
                reassignment.retained_category,
                reassignment.retained_at,
                reassignment.highlight_id
            ],
        )?;
        if changed == 0 {
            return Err(PersistenceError::NotFound(format!(
                "Das Highlight mit der ID {} wurde nicht gefunden.",
                reassignment.highlight_id
            )));
        }
    }
    Ok(())
}

/// Persistiert eine von der Domain berechnete Massen-Neuberechnung in einer
/// einzigen Transaktion.
pub fn apply_rule_assignments(
    connection: &mut Connection,
    reassignments: &[RuleReassignment],
) -> Result<(), PersistenceError> {
    let transaction = connection.transaction()?;
    apply_reassignments(&transaction, reassignments)?;
    transaction.commit()?;
    Ok(())
}
