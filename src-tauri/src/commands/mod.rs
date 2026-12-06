//! Tauri-Kommandos (IPC-Grenze).
//!
//! Die Kommandos sind die einzige Schnittstelle zwischen React und SQLite.
//! Es werden ausschließlich typisierte Anfragen angenommen; generische
//! SQL-Strings aus der Oberfläche sind nicht möglich.

use std::path::Path;
use std::sync::{MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::persistence::{
    write_pdf_file, DoubleBillingMode, PersistenceError, ProfileInfo, ProfileManager, ProfileState,
    RuleDeletionOutcome, RuleDeletionStrategy, RuleReassignment, SeasonSnapshot,
};

/// Fehlerformat an der IPC-Grenze.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandError {
    pub code: String,
    pub message: String,
}

impl CommandError {
    fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_string(),
            message: message.into(),
        }
    }
}

impl From<PersistenceError> for CommandError {
    fn from(error: PersistenceError) -> Self {
        Self {
            code: error.code().to_string(),
            message: error.message(),
        }
    }
}

impl<'a> From<PoisonError<MutexGuard<'a, ProfileManager>>> for CommandError {
    fn from(_: PoisonError<MutexGuard<'a, ProfileManager>>) -> Self {
        Self::new(
            "STATE_LOCK",
            "Der Profilzustand ist nicht verfügbar. Bitte starten Sie die Anwendung neu.",
        )
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProfileRequest {
    pub path: String,
    pub profile_name: String,
    pub season_label: Option<String>,
    pub default_double_billing_mode: Option<DoubleBillingMode>,
    pub overwrite: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathRequest {
    pub path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveSeasonRequest {
    pub season: SeasonSnapshot,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteGameDayRequest {
    pub game_day_id: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeletePriceRuleRequest {
    pub rule_id: i64,
    pub strategy: RuleDeletionStrategy,
    #[serde(default)]
    pub affected_highlight_ids: Vec<i64>,
    #[serde(default)]
    pub reassignments: Vec<RuleReassignment>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfSaveRequest {
    pub path: String,
    pub bytes: Vec<u8>,
}

fn lock_manager<'a>(
    state: &'a State<'_, ProfileState>,
) -> Result<MutexGuard<'a, ProfileManager>, CommandError> {
    state.0.lock().map_err(CommandError::from)
}

/// Liefert die Version der Anwendung an die Oberfläche.
#[tauri::command]
pub fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
pub fn profile_create(
    state: State<'_, ProfileState>,
    request: CreateProfileRequest,
) -> Result<ProfileInfo, CommandError> {
    let mut manager = lock_manager(&state)?;
    Ok(manager.create(
        Path::new(&request.path),
        &request.profile_name,
        request.season_label.as_deref(),
        request
            .default_double_billing_mode
            .unwrap_or(DoubleBillingMode::ExemptBoth),
        request.overwrite.unwrap_or(false),
    )?)
}

#[tauri::command]
pub fn profile_open(
    state: State<'_, ProfileState>,
    request: PathRequest,
) -> Result<ProfileInfo, CommandError> {
    let mut manager = lock_manager(&state)?;
    Ok(manager.open(Path::new(&request.path))?)
}

#[tauri::command]
pub fn profile_switch(
    state: State<'_, ProfileState>,
    request: PathRequest,
) -> Result<ProfileInfo, CommandError> {
    let mut manager = lock_manager(&state)?;
    Ok(manager.switch_to(Path::new(&request.path))?)
}

#[tauri::command]
pub fn profile_close(state: State<'_, ProfileState>) -> Result<(), CommandError> {
    let mut manager = lock_manager(&state)?;
    manager.close();
    Ok(())
}

#[tauri::command]
pub fn profile_info(state: State<'_, ProfileState>) -> Result<Option<ProfileInfo>, CommandError> {
    let manager = lock_manager(&state)?;
    Ok(manager.info())
}

#[tauri::command]
pub fn profile_load_season(state: State<'_, ProfileState>) -> Result<SeasonSnapshot, CommandError> {
    let manager = lock_manager(&state)?;
    Ok(manager.load_season()?)
}

#[tauri::command]
pub fn profile_save_season(
    state: State<'_, ProfileState>,
    request: SaveSeasonRequest,
) -> Result<(), CommandError> {
    let mut manager = lock_manager(&state)?;
    manager.save_season(&request.season)?;
    Ok(())
}

#[tauri::command]
pub fn game_day_delete(
    state: State<'_, ProfileState>,
    request: DeleteGameDayRequest,
) -> Result<(), CommandError> {
    let mut manager = lock_manager(&state)?;
    manager.delete_game_day(request.game_day_id)?;
    Ok(())
}

#[tauri::command]
pub fn price_rule_delete(
    state: State<'_, ProfileState>,
    request: DeletePriceRuleRequest,
) -> Result<RuleDeletionOutcome, CommandError> {
    let mut manager = lock_manager(&state)?;
    Ok(manager.delete_price_rule(
        request.rule_id,
        request.strategy,
        &request.affected_highlight_ids,
        &request.reassignments,
    )?)
}

/// Speichert ein bereits im Frontend erzeugtes PDF am gewählten Pfad.
///
/// Der Pfad wird im Persistence-Kern validiert; dort liegen auch die Tests
/// für ungültige Endungen, fehlende Ordner und leere PDF-Daten.
#[tauri::command]
pub fn pdf_save(request: PdfSaveRequest) -> Result<(), CommandError> {
    write_pdf_file(Path::new(&request.path), &request.bytes)?;
    Ok(())
}
