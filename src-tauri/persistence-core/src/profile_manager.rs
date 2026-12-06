//! Profilverwaltung: Es ist immer höchstens ein Profil geöffnet.

use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::Connection;

use crate::database::{create_profile_file, open_profile_file, read_meta};
use crate::error::PersistenceError;
use crate::model::{
    DoubleBillingMode, ProfileInfo, RuleDeletionOutcome, RuleDeletionStrategy, RuleReassignment,
    SeasonSnapshot,
};
use crate::repository;

struct OpenProfile {
    path: PathBuf,
    connection: Connection,
    info: ProfileInfo,
}

/// Hält die aktuell geöffnete `.hkc`-Datei.
pub struct ProfileManager {
    app_version: String,
    current: Option<OpenProfile>,
}

impl ProfileManager {
    pub fn new(app_version: impl Into<String>) -> Self {
        Self {
            app_version: app_version.into(),
            current: None,
        }
    }

    pub fn app_version(&self) -> &str {
        &self.app_version
    }

    /// Legt eine neue Profildatei an und öffnet sie.
    ///
    /// Eine bereits geöffnete Datei wird erst ersetzt, nachdem die neue Datei
    /// erfolgreich erstellt und geöffnet wurde.
    pub fn create(
        &mut self,
        path: &Path,
        profile_name: &str,
        season_label: Option<&str>,
        default_double_billing_mode: DoubleBillingMode,
        overwrite: bool,
    ) -> Result<ProfileInfo, PersistenceError> {
        if let Some(current) = &self.current {
            if same_path(&current.path, path) {
                return Err(PersistenceError::AnotherProfileOpen(
                    current.path.display().to_string(),
                ));
            }
        }

        create_profile_file(
            path,
            profile_name,
            season_label,
            default_double_billing_mode,
            overwrite,
            &self.app_version,
        )?;

        let opened = self.open_connection(path)?;
        let info = opened.info.clone();
        self.current = Some(opened);
        Ok(info)
    }

    /// Öffnet eine vorhandene Datei. Ist bereits ein Profil geöffnet, wird ein
    /// Fehler zurückgegeben; zum Wechseln dient [`ProfileManager::switch_to`].
    pub fn open(&mut self, path: &Path) -> Result<ProfileInfo, PersistenceError> {
        if let Some(current) = &self.current {
            return Err(PersistenceError::AnotherProfileOpen(
                current.path.display().to_string(),
            ));
        }
        let opened = self.open_connection(path)?;
        let info = opened.info.clone();
        self.current = Some(opened);
        Ok(info)
    }

    /// Wechselt das Profil. Schlägt das Öffnen fehl, bleibt das bisherige
    /// Profil geöffnet.
    pub fn switch_to(&mut self, path: &Path) -> Result<ProfileInfo, PersistenceError> {
        let opened = self.open_connection(path)?;
        let info = opened.info.clone();
        self.current = Some(opened);
        Ok(info)
    }

    pub fn close(&mut self) {
        self.current = None;
    }

    pub fn info(&self) -> Option<ProfileInfo> {
        self.current.as_ref().map(|current| current.info.clone())
    }

    pub fn load_season(&self) -> Result<SeasonSnapshot, PersistenceError> {
        let current = self
            .current
            .as_ref()
            .ok_or(PersistenceError::NoProfileOpen)?;
        repository::load_season(&current.connection)
    }

    pub fn save_season(&mut self, season: &SeasonSnapshot) -> Result<(), PersistenceError> {
        let current = self
            .current
            .as_mut()
            .ok_or(PersistenceError::NoProfileOpen)?;
        repository::replace_season(&mut current.connection, season, &self.app_version)?;
        current.info = read_profile_info(&current.connection, &current.path)?;
        Ok(())
    }

    pub fn delete_game_day(&mut self, game_day_id: i64) -> Result<(), PersistenceError> {
        let current = self
            .current
            .as_mut()
            .ok_or(PersistenceError::NoProfileOpen)?;
        repository::delete_game_day(&mut current.connection, game_day_id)
    }

    pub fn delete_price_rule(
        &mut self,
        rule_id: i64,
        strategy: RuleDeletionStrategy,
        affected_highlight_ids: &[i64],
        reassignments: &[RuleReassignment],
    ) -> Result<RuleDeletionOutcome, PersistenceError> {
        let current = self
            .current
            .as_mut()
            .ok_or(PersistenceError::NoProfileOpen)?;
        repository::delete_price_rule(
            &mut current.connection,
            rule_id,
            strategy,
            affected_highlight_ids,
            reassignments,
        )
    }

    pub fn apply_rule_assignments(
        &mut self,
        reassignments: &[RuleReassignment],
    ) -> Result<(), PersistenceError> {
        let current = self
            .current
            .as_mut()
            .ok_or(PersistenceError::NoProfileOpen)?;
        repository::apply_rule_assignments(&mut current.connection, reassignments)
    }

    fn open_connection(&self, path: &Path) -> Result<OpenProfile, PersistenceError> {
        let connection = open_profile_file(path, &self.app_version)?;
        let canonical = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
        let info = read_profile_info(&connection, &canonical)?;
        Ok(OpenProfile {
            path: canonical,
            connection,
            info,
        })
    }
}

fn read_profile_info(
    connection: &Connection,
    path: &Path,
) -> Result<ProfileInfo, PersistenceError> {
    let meta = read_meta(connection)?;
    let (profile_name, season_label): (String, Option<String>) = connection.query_row(
        "SELECT profile_name, season_label FROM team_profile WHERE id = 1",
        [],
        |row| Ok((row.get(0)?, row.get(1)?)),
    )?;

    Ok(ProfileInfo {
        path: path.display().to_string(),
        meta,
        profile_name,
        season_label,
    })
}

fn same_path(a: &Path, b: &Path) -> bool {
    match (fs::canonicalize(a), fs::canonicalize(b)) {
        (Ok(a), Ok(b)) => a == b,
        _ => a == b,
    }
}
