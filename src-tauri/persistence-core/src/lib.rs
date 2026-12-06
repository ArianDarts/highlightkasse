//! Persistenz-Kern der Highlightkasse.
//!
//! Diese Bibliothek enthält ausschließlich Datenbankzugriff, Schema-Migration,
//! Profilverwaltung und transaktionale Schreibvorgänge. Fachliche Regeln wie
//! Preiszuordnung und Beitragsberechnung bleiben in der TypeScript-Domain.

pub mod database;
pub mod error;
pub mod file_export;
pub mod model;
pub mod profile_manager;
pub mod repository;
pub mod schema;

pub use error::PersistenceError;
pub use file_export::write_pdf_file;
pub use model::*;
pub use profile_manager::ProfileManager;
pub use schema::{APPLICATION_ID, CURRENT_SCHEMA_VERSION, SQLITE_APPLICATION_ID};
