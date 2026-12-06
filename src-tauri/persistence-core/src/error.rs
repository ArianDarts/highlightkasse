use std::fmt;

/// Fehler der Persistenzschicht.
///
/// Die Varianten tragen bereits eine verständliche deutsche Meldung. Der
/// stabile `code` wird an der IPC-Grenze an die Oberfläche weitergegeben.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PersistenceError {
    Io(String),
    Database(String),
    InvalidFileExtension(String),
    ProfileAlreadyExists(String),
    NotFound(String),
    NoProfileOpen,
    AnotherProfileOpen(String),
    CorruptProfile(String),
    IncompatibleProfile(String),
    InvalidData(String),
    InvalidExportPath(String),
}

impl PersistenceError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::Io(_) => "IO_ERROR",
            Self::Database(_) => "DATABASE_ERROR",
            Self::InvalidFileExtension(_) => "INVALID_FILE_EXTENSION",
            Self::ProfileAlreadyExists(_) => "PROFILE_ALREADY_EXISTS",
            Self::NotFound(_) => "NOT_FOUND",
            Self::NoProfileOpen => "NO_PROFILE_OPEN",
            Self::AnotherProfileOpen(_) => "ANOTHER_PROFILE_OPEN",
            Self::CorruptProfile(_) => "CORRUPT_PROFILE",
            Self::IncompatibleProfile(_) => "INCOMPATIBLE_PROFILE",
            Self::InvalidData(_) => "INVALID_DATA",
            Self::InvalidExportPath(_) => "INVALID_EXPORT_PATH",
        }
    }

    pub fn message(&self) -> String {
        self.to_string()
    }
}

impl fmt::Display for PersistenceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(message) => write!(f, "Dateifehler: {message}"),
            Self::Database(message) => write!(f, "Datenbankfehler: {message}"),
            Self::InvalidFileExtension(path) => write!(
                f,
                "Die Datei „{path}“ hat nicht die erforderliche Endung .hkc."
            ),
            Self::ProfileAlreadyExists(path) => write!(
                f,
                "Die Profildatei „{path}“ existiert bereits und wird nicht automatisch überschrieben."
            ),
            Self::NotFound(message) => write!(f, "{message}"),
            Self::NoProfileOpen => write!(f, "Es ist kein Profil geöffnet."),
            Self::AnotherProfileOpen(path) => write!(
                f,
                "Es ist bereits ein anderes Profil geöffnet. Bitte schließen Sie zuerst „{path}“."
            ),
            Self::CorruptProfile(message) => {
                write!(f, "Die Profildatei ist beschädigt: {message}")
            }
            Self::IncompatibleProfile(message) => {
                write!(f, "Die Profildatei ist nicht kompatibel: {message}")
            }
            Self::InvalidData(message) => write!(f, "Ungültige Profildaten: {message}"),
            Self::InvalidExportPath(message) => write!(f, "{message}"),
        }
    }
}

impl std::error::Error for PersistenceError {}

impl From<std::io::Error> for PersistenceError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error.to_string())
    }
}

impl From<rusqlite::Error> for PersistenceError {
    fn from(error: rusqlite::Error) -> Self {
        if is_not_a_database(&error) {
            Self::CorruptProfile(error.to_string())
        } else {
            Self::Database(error.to_string())
        }
    }
}

/// Erkennt SQLite-Fehler, die auf eine beschädigte oder fremde Datei deuten.
pub fn is_not_a_database(error: &rusqlite::Error) -> bool {
    match error {
        rusqlite::Error::SqliteFailure(code, _) => matches!(
            code.code,
            rusqlite::ErrorCode::NotADatabase | rusqlite::ErrorCode::DatabaseCorrupt
        ),
        _ => false,
    }
}
