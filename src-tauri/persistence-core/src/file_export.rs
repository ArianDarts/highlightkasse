//! Lokales Schreiben von PDF-Exporten.
//!
//! Der Exportpfad kommt aus einem nativen Speichern-Dialog. Vor dem Schreiben
//! wird er defensiv geprüft, damit ein fehlerhafter Pfad eine verständliche
//! deutsche Meldung erzeugt und keine fremde Datei überschrieben wird.

use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::error::PersistenceError;

fn temporary_path(path: &Path) -> PathBuf {
    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("bericht.pdf");
    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    path.with_file_name(format!(".{file_name}.tmp-{}-{unique}", std::process::id()))
}

/// Schreibt ein bereits erzeugtes PDF an den angegebenen Pfad.
///
/// Die Bytes werden zuerst vollständig in eine temporäre Datei im Zielordner
/// geschrieben. Erst danach wird die Zieldatei ersetzt. Ein Schreibfehler kann
/// dadurch keine bereits vorhandene PDF-Datei abschneiden.
pub fn write_pdf_file(path: &Path, bytes: &[u8]) -> Result<(), PersistenceError> {
    if path.as_os_str().is_empty() {
        return Err(PersistenceError::InvalidExportPath(
            "Der Exportpfad ist leer.".to_string(),
        ));
    }

    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default();
    if !extension.eq_ignore_ascii_case("pdf") {
        return Err(PersistenceError::InvalidExportPath(format!(
            "Die Exportdatei „{}“ muss die Endung .pdf haben.",
            path.display()
        )));
    }

    if bytes.is_empty() {
        return Err(PersistenceError::InvalidData(
            "Das zu speichernde PDF enthält keine Daten.".to_string(),
        ));
    }
    if !bytes.starts_with(b"%PDF-") {
        return Err(PersistenceError::InvalidData(
            "Die zu speichernden Daten sind kein gültiges PDF.".to_string(),
        ));
    }

    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() && !parent.is_dir() {
            return Err(PersistenceError::InvalidExportPath(format!(
                "Der Zielordner „{}“ existiert nicht.",
                parent.display()
            )));
        }
    }

    let temporary = temporary_path(path);
    let result = (|| -> Result<(), PersistenceError> {
        {
            let mut file = File::create(&temporary)?;
            file.write_all(bytes)?;
            file.sync_all()?;
        }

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
#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::write_pdf_file;
    use crate::error::PersistenceError;

    const PDF: &[u8] = b"%PDF-1.7\n%test\n%%EOF\n";

    struct TempDirectory {
        path: PathBuf,
    }

    impl TempDirectory {
        fn new() -> Self {
            let unique = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .expect("Zeit")
                .as_nanos();
            let path = std::env::temp_dir().join(format!(
                "highlightkasse-pdf-{}-{unique}",
                std::process::id()
            ));
            fs::create_dir_all(&path).expect("Temporärordner");
            Self { path }
        }

        fn file(&self, name: &str) -> PathBuf {
            self.path.join(name)
        }
    }

    impl Drop for TempDirectory {
        fn drop(&mut self) {
            fs::remove_dir_all(&self.path).ok();
        }
    }

    #[test]
    fn writes_a_pdf_to_the_selected_path() {
        let directory = TempDirectory::new();
        let target = directory.file("bericht.pdf");

        write_pdf_file(&target, PDF).expect("PDF schreiben");

        assert_eq!(fs::read(&target).expect("PDF lesen"), PDF);
    }

    #[test]
    fn accepts_uppercase_extension() {
        let directory = TempDirectory::new();
        let target = directory.file("BERICHT.PDF");

        write_pdf_file(&target, PDF).expect("PDF schreiben");

        assert!(target.is_file());
    }

    #[test]
    fn rejects_missing_or_wrong_extension() {
        let directory = TempDirectory::new();

        let missing = write_pdf_file(&directory.file("bericht"), PDF);
        assert!(matches!(
            missing,
            Err(PersistenceError::InvalidExportPath(_))
        ));

        let wrong = write_pdf_file(&directory.file("bericht.txt"), PDF);
        assert!(matches!(wrong, Err(PersistenceError::InvalidExportPath(_))));
    }

    #[test]
    fn rejects_empty_or_invalid_pdf_data() {
        let directory = TempDirectory::new();
        let target = directory.file("bericht.pdf");

        assert!(matches!(
            write_pdf_file(&target, b""),
            Err(PersistenceError::InvalidData(_))
        ));
        assert!(matches!(
            write_pdf_file(&target, b"kein pdf"),
            Err(PersistenceError::InvalidData(_))
        ));
        assert!(!target.exists());
    }

    #[test]
    fn invalid_data_does_not_truncate_an_existing_pdf() {
        let directory = TempDirectory::new();
        let target = directory.file("bericht.pdf");

        write_pdf_file(&target, PDF).expect("PDF schreiben");
        assert!(matches!(
            write_pdf_file(&target, b"kein pdf"),
            Err(PersistenceError::InvalidData(_))
        ));
        assert_eq!(fs::read(&target).expect("PDF lesen"), PDF);
    }

    #[test]
    fn replaces_an_existing_file_without_leaving_temporary_files() {
        let directory = TempDirectory::new();
        let target = directory.file("bericht.pdf");
        let old_pdf = b"%PDF-1.7\n%alt\n%%EOF\n";
        let new_pdf = b"%PDF-1.7\n%neu\n%%EOF\n";

        write_pdf_file(&target, old_pdf).expect("altes PDF schreiben");
        write_pdf_file(&target, new_pdf).expect("neues PDF schreiben");

        assert_eq!(fs::read(&target).expect("PDF lesen"), new_pdf);
        let leftovers: Vec<_> = fs::read_dir(&directory.path)
            .expect("Ordner lesen")
            .filter_map(|entry| entry.ok())
            .filter(|entry| entry.file_name().to_string_lossy().contains(".tmp-"))
            .collect();
        assert!(leftovers.is_empty(), "temporäre Dateien verblieben");
    }

    #[test]
    fn rejects_a_missing_target_directory() {
        let directory = TempDirectory::new();
        let target = directory.path.join("nicht-vorhanden").join("bericht.pdf");

        let result = write_pdf_file(&target, PDF);

        assert!(matches!(
            result,
            Err(PersistenceError::InvalidExportPath(_))
        ));
    }
}
