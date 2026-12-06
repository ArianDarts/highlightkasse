//! Persistenzschicht (SQLite-Repositories).
//!
//! Die eigentliche Implementierung liegt im eigenständigen Crate
//! `highlightkasse-persistence`, damit Datenbank und Schema unabhängig von
//! Tauri und der Oberfläche testbar bleiben.
//!
//! Vorgaben aus TECHNICAL_REQUIREMENTS.md:
//! - eine SQLite-Datei pro Mannschaftsprofil und Saison
//! - `PRAGMA foreign_keys = ON`
//! - `PRAGMA integrity_check` beim Öffnen
//! - Transaktionen für Mehrfachänderungen
//! - keine SQL-Abfragen in UI-Komponenten

use std::sync::Mutex;

pub use highlightkasse_persistence::*;

/// Tauri-verwalteter Zustand: Es kann immer nur ein Profil geöffnet sein.
pub struct ProfileState(pub Mutex<ProfileManager>);

impl ProfileState {
    pub fn new(app_version: impl Into<String>) -> Self {
        Self(Mutex::new(ProfileManager::new(app_version)))
    }
}
