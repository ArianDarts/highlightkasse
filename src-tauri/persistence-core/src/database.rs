//! Öffnen, Anlegen, Prüfen und Migrieren portabler `.hkc`-Dateien.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};

use crate::error::{is_not_a_database, PersistenceError};
use crate::model::{AppMeta, DoubleBillingMode};
use crate::schema::{APPLICATION_ID, CURRENT_SCHEMA_VERSION, MIGRATIONS, SQLITE_APPLICATION_ID};

/// Setzt die verbindlichen SQLite-Einstellungen für eine geöffnete Datei.
pub fn configure(connection: &Connection) -> Result<(), PersistenceError> {
    connection.busy_timeout(Duration::from_secs(5))?;
    connection.execute_batch(
        "PRAGMA foreign_keys = ON;
         PRAGMA journal_mode = DELETE;
         PRAGMA synchronous = FULL;",
    )?;

    let foreign_keys: i64 = connection.query_row("PRAGMA foreign_keys", [], |row| row.get(0))?;
    if foreign_keys != 1 {
        return Err(PersistenceError::Database(
            "Fremdschlüsselprüfung konnte nicht aktiviert werden.".to_string(),
        ));
    }
    Ok(())
}

/// Führt `PRAGMA integrity_check` und `PRAGMA foreign_key_check` aus.
pub fn integrity_check(connection: &Connection) -> Result<(), PersistenceError> {
    let result: String = connection
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(map_database_error)?;

    if result != "ok" {
        return Err(PersistenceError::CorruptProfile(result));
    }

    let mut statement = connection.prepare("PRAGMA foreign_key_check")?;
    let violations = statement
        .query_map([], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    if !violations.is_empty() {
        return Err(PersistenceError::CorruptProfile(format!(
            "Fremdschlüsselverletzungen in: {}",
            violations.join(", ")
        )));
    }

    Ok(())
}

fn map_database_error(error: rusqlite::Error) -> PersistenceError {
    if is_not_a_database(&error) {
        PersistenceError::CorruptProfile(error.to_string())
    } else {
        PersistenceError::Database(error.to_string())
    }
}

fn table_exists(connection: &Connection, name: &str) -> Result<bool, PersistenceError> {
    let count: i64 = connection.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
        [name],
        |row| row.get(0),
    )?;
    Ok(count > 0)
}

fn user_table_count(connection: &Connection) -> Result<i64, PersistenceError> {
    Ok(connection.query_row(
        "SELECT COUNT(*) FROM sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
        [],
        |row| row.get(0),
    )?)
}

/// Liest die Schema-Version. `AppMeta.schema_version` ist maßgeblich; für
/// Dateien ohne diese Tabelle dient `PRAGMA user_version` als Rückfall.
pub fn read_schema_version(connection: &Connection) -> Result<i64, PersistenceError> {
    if table_exists(connection, "app_meta")? {
        let version: Option<i64> = connection
            .query_row(
                "SELECT schema_version FROM app_meta WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(version) = version {
            return Ok(version);
        }
    }

    Ok(connection.query_row("PRAGMA user_version", [], |row| row.get(0))?)
}

/// Liest die Kennung aus `AppMeta`, falls die Tabelle vorhanden ist.
pub fn read_application_id(connection: &Connection) -> Result<Option<String>, PersistenceError> {
    if !table_exists(connection, "app_meta")? {
        return Ok(None);
    }

    Ok(connection
        .query_row(
            "SELECT application_id FROM app_meta WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .optional()?)
}

pub fn read_meta(connection: &Connection) -> Result<AppMeta, PersistenceError> {
    connection
        .query_row(
            "SELECT application_id, schema_version, app_version, created_at
             FROM app_meta WHERE id = 1",
            [],
            |row| {
                Ok(AppMeta {
                    application_id: row.get(0)?,
                    schema_version: row.get(1)?,
                    app_version: row.get(2)?,
                    created_at: row.get(3)?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| {
            PersistenceError::IncompatibleProfile(
                "Die Datei enthält keine Highlightkasse-Kennung.".to_string(),
            )
        })
}

pub fn now_iso(connection: &Connection) -> Result<String, PersistenceError> {
    Ok(
        connection.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", [], |row| {
            row.get(0)
        })?,
    )
}

fn apply_migrations(
    connection: &mut Connection,
    from_version: i64,
    migrations: &[(i64, &str)],
) -> Result<(), PersistenceError> {
    for (version, sql) in migrations {
        if *version <= from_version {
            continue;
        }

        let transaction = connection.transaction()?;
        transaction.execute_batch(sql)?;

        let has_meta: i64 = transaction.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'app_meta'",
            [],
            |row| row.get(0),
        )?;
        if has_meta > 0 {
            transaction.execute(
                "UPDATE app_meta SET schema_version = ?1 WHERE id = 1",
                [version],
            )?;
        }
        transaction.pragma_update(None, "user_version", version)?;
        transaction.commit()?;
    }
    Ok(())
}

/// Prüft und migriert eine geöffnete Datenbank.
pub fn migrate(
    connection: &mut Connection,
    path: &Path,
    _app_version: &str,
) -> Result<(), PersistenceError> {
    migrate_to(connection, path, CURRENT_SCHEMA_VERSION, MIGRATIONS)
}

/// Interne Migrationsroutine mit explizitem Ziel und Migrationsliste.
/// Getrennt, damit die Sicherungskopie vor Migrationen testbar ist.
fn migrate_to(
    connection: &mut Connection,
    path: &Path,
    target_version: i64,
    migrations: &[(i64, &str)],
) -> Result<(), PersistenceError> {
    if !table_exists(connection, "app_meta")? {
        if user_table_count(connection)? > 0 {
            return Err(PersistenceError::IncompatibleProfile(
                "Die Datei ist keine Highlightkasse-Datei (AppMeta fehlt).".to_string(),
            ));
        }

        // Leere SQLite-Datei: Schema neu anlegen.
        apply_migrations(connection, 0, migrations)?;
        return Ok(());
    }

    let application_id = read_application_id(connection)?.ok_or_else(|| {
        PersistenceError::IncompatibleProfile(
            "Die Datei enthält keine Highlightkasse-Kennung.".to_string(),
        )
    })?;
    if application_id != APPLICATION_ID {
        return Err(PersistenceError::IncompatibleProfile(format!(
            "Unbekannte Anwendungskennung „{application_id}“."
        )));
    }

    let version = read_schema_version(connection)?;
    if version > target_version {
        return Err(PersistenceError::IncompatibleProfile(format!(
            "Die Datei verwendet Schema-Version {version}; diese Anwendung unterstützt höchstens Version {target_version}."
        )));
    }
    if version < 1 {
        return Err(PersistenceError::IncompatibleProfile(format!(
            "Ungültige Schema-Version {version}."
        )));
    }

    if version < target_version {
        create_backup(path)?;
        apply_migrations(connection, version, migrations)?;
    }

    Ok(())
}

pub fn validate_extension(path: &Path) -> Result<(), PersistenceError> {
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default();
    if !extension.eq_ignore_ascii_case("hkc") {
        return Err(PersistenceError::InvalidFileExtension(
            path.display().to_string(),
        ));
    }
    Ok(())
}

fn temp_path(path: &Path) -> PathBuf {
    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("profil.hkc");
    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    path.with_file_name(format!(".{file_name}.tmp-{}-{unique}", std::process::id()))
}

/// Legt eine Sicherungskopie neben der Profildatei an.
pub fn create_backup(path: &Path) -> Result<PathBuf, PersistenceError> {
    if !path.exists() {
        return Err(PersistenceError::NotFound(format!(
            "Die Profildatei „{}“ wurde nicht gefunden.",
            path.display()
        )));
    }

    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("profil.hkc");
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default();

    let mut counter = 0_u32;
    let backup = loop {
        let suffix = if counter == 0 {
            String::new()
        } else {
            format!("-{counter}")
        };
        let candidate = path.with_file_name(format!("{file_name}.backup-{stamp}{suffix}.bak"));
        if !candidate.exists() {
            break candidate;
        }
        counter += 1;
    };

    fs::copy(path, &backup)?;
    Ok(backup)
}

/// Erstellt eine neue, leere Profildatei.
///
/// Eine vorhandene Datei wird nur ersetzt, wenn `overwrite` ausdrücklich
/// gesetzt ist. In diesem Fall wird vorher eine Sicherungskopie angelegt.
pub fn create_profile_file(
    path: &Path,
    profile_name: &str,
    season_label: Option<&str>,
    default_double_billing_mode: DoubleBillingMode,
    overwrite: bool,
    app_version: &str,
) -> Result<(), PersistenceError> {
    validate_extension(path)?;

    let profile_name = profile_name.trim();
    if profile_name.is_empty() {
        return Err(PersistenceError::InvalidData(
            "Der Profilname ist Pflicht.".to_string(),
        ));
    }

    if path.exists() {
        if !overwrite {
            return Err(PersistenceError::ProfileAlreadyExists(
                path.display().to_string(),
            ));
        }
        create_backup(path)?;
    }

    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    if !parent.exists() {
        return Err(PersistenceError::Io(format!(
            "Der Ordner „{}“ existiert nicht.",
            parent.display()
        )));
    }

    let temporary = temp_path(path);
    let result = (|| -> Result<(), PersistenceError> {
        let mut connection = Connection::open(&temporary)?;
        configure(&connection)?;
        migrate(&mut connection, &temporary, app_version)?;

        let now = now_iso(&connection)?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO app_meta
                (id, application_id, schema_version, app_version, created_at)
             VALUES (1, ?1, ?2, ?3, ?4)",
            params![APPLICATION_ID, CURRENT_SCHEMA_VERSION, app_version, now],
        )?;
        transaction.execute(
            "INSERT INTO team_profile
                (id, profile_name, season_label, currency,
                 default_double_billing_mode, created_at, updated_at)
             VALUES (1, ?1, ?2, 'EUR', ?3, ?4, ?4)",
            params![profile_name, season_label, default_double_billing_mode, now],
        )?;
        transaction.commit()?;
        drop(connection);

        // Auf Windows kann rename ein vorhandenes Ziel nicht ersetzen.
        if path.exists() {
            fs::remove_file(path)?;
        }
        fs::rename(&temporary, path)?;
        Ok(())
    })();

    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

/// Öffnet eine vorhandene Profildatei, prüft Integrität und Schema und
/// aktualisiert die zuletzt verwendete App-Version.
pub fn open_profile_file(path: &Path, app_version: &str) -> Result<Connection, PersistenceError> {
    validate_extension(path)?;

    if !path.exists() {
        return Err(PersistenceError::NotFound(format!(
            "Die Profildatei „{}“ wurde nicht gefunden.",
            path.display()
        )));
    }

    let mut connection = Connection::open(path).map_err(map_database_error)?;
    configure(&connection)?;
    integrity_check(&connection)?;
    migrate(&mut connection, path, app_version)?;

    let meta = read_meta(&connection)?;
    if meta.application_id != APPLICATION_ID {
        return Err(PersistenceError::IncompatibleProfile(format!(
            "Unbekannte Anwendungskennung „{}“.",
            meta.application_id
        )));
    }
    if meta.schema_version != CURRENT_SCHEMA_VERSION {
        return Err(PersistenceError::IncompatibleProfile(format!(
            "Die Datei verwendet Schema-Version {}; erwartet wird {}.",
            meta.schema_version, CURRENT_SCHEMA_VERSION
        )));
    }

    connection.execute(
        "UPDATE app_meta SET app_version = ?1 WHERE id = 1",
        [app_version],
    )?;

    // Header-Kennung nachziehen, falls sie bei älteren Dateien fehlt.
    connection.pragma_update(None, "application_id", SQLITE_APPLICATION_ID)?;

    Ok(connection)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn unique_directory() -> PathBuf {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "highlightkasse-migration-test-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&directory).unwrap();
        directory
    }

    #[test]
    fn backup_is_created_before_a_schema_migration() {
        let directory = unique_directory();
        let path = directory.join("migration.hkc");

        create_profile_file(
            &path,
            "Migrationstest",
            None,
            DoubleBillingMode::ExemptBoth,
            false,
            "test",
        )
        .unwrap();

        let mut connection = Connection::open(&path).unwrap();
        configure(&connection).unwrap();
        assert_eq!(
            read_schema_version(&connection).unwrap(),
            CURRENT_SCHEMA_VERSION
        );

        let next_version = CURRENT_SCHEMA_VERSION + 1;
        let probe_sql = "CREATE TABLE migration_probe (id INTEGER PRIMARY KEY);";
        let migrations: &[(i64, &str)] = &[(1, ""), (2, ""), (next_version, probe_sql)];
        migrate_to(&mut connection, &path, next_version, migrations).unwrap();

        assert_eq!(read_schema_version(&connection).unwrap(), next_version);
        let probe_tables: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master
                 WHERE type = 'table' AND name = 'migration_probe'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(probe_tables, 1);

        let backups = fs::read_dir(&directory)
            .unwrap()
            .filter_map(|entry| entry.ok())
            .filter(|entry| entry.file_name().to_string_lossy().contains(".backup-"))
            .count();
        assert_eq!(backups, 1);

        drop(connection);
        fs::remove_dir_all(&directory).ok();
    }
}
