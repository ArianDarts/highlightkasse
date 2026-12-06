/**
 * Ablauf der Profilverwaltung: native Dateiauswahl + `ProfileSession`.
 *
 * Diese Schicht enthält keine React- und keine Tauri-spezifische Logik. Sie
 * nimmt den Gateway und den Dialog-Adapter entgegen, sodass der vollständige
 * Ablauf ohne Tauri-Laufzeit getestet werden kann.
 */
import {
  ProfileSession,
  type ActiveProfile,
  type CreateProfileRequest,
  type ProfileGateway
} from "./profile";
import type { ProfileDialogAdapter } from "./profileDialogs";

const HKC_EXTENSION = ".hkc";

/** Unter Windows reservierte Dateinamen (unabhängig von der Groß-/Kleinschreibung). */
const WINDOWS_RESERVED_NAME =
  /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const MAX_FILE_NAME_LENGTH = 120;

/** Ergänzt die Endung `.hkc`, falls der Dialog sie nicht gesetzt hat. */
export function ensureHkcExtension(path: string): string {
  const trimmed = path.trim();
  if (trimmed.toLowerCase().endsWith(HKC_EXTENSION)) {
    return trimmed;
  }
  return `${trimmed}${HKC_EXTENSION}`;
}

/** Baut einen unter Windows gültigen Vorschlagsdateinamen. */
export function defaultProfileFileName(profileName: string): string {
  let cleaned = profileName
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    // Windows verbietet Punkte und Leerzeichen am Ende eines Dateinamens.
    .replace(/[. ]+$/g, "")
    .trim();

  if (cleaned.length === 0 || /^\.+$/.test(cleaned)) {
    cleaned = "Mannschaft";
  }
  if (WINDOWS_RESERVED_NAME.test(cleaned)) {
    cleaned = `_${cleaned}`;
  }
  if (cleaned.length > MAX_FILE_NAME_LENGTH) {
    cleaned = cleaned
      .slice(0, MAX_FILE_NAME_LENGTH)
      .replace(/[. ]+$/g, "")
      .trim();
  }

  return `${cleaned}${HKC_EXTENSION}`;
}

/** Liest den stabilen Fehlercode aus einem Tauri-IPC-Fehler. */
export function errorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") {
      return code;
    }
  }
  return null;
}

export function isProfileAlreadyExists(error: unknown): boolean {
  return errorCode(error) === "PROFILE_ALREADY_EXISTS";
}

/**
 * Legt nach der nativen Speichern-Auswahl ein neues Profil an.
 *
 * - Abbruch liefert `null`.
 * - Existiert die Datei bereits, wird erst nach ausdrücklicher Bestätigung
 *   mit `overwrite` neu angelegt (die Persistenz legt vorher ein Backup an).
 * - Alle anderen Fehler werden unverändert weitergereicht.
 */
export async function createProfileWithDialog(
  gateway: ProfileGateway,
  dialogs: ProfileDialogAdapter,
  profile: ActiveProfile
): Promise<ProfileSession | null> {
  const selected = await dialogs.saveProfileFile(
    defaultProfileFileName(profile.name)
  );
  if (!selected) {
    return null;
  }

  const path = ensureHkcExtension(selected);
  const request: CreateProfileRequest = {
    path,
    profileName: profile.name,
    seasonLabel: profile.seasonLabel
  };

  try {
    return await ProfileSession.create(gateway, request);
  } catch (error) {
    if (!isProfileAlreadyExists(error)) {
      throw error;
    }
    const overwrite = await dialogs.confirmOverwrite(path);
    if (!overwrite) {
      return null;
    }
    return ProfileSession.create(gateway, { ...request, overwrite: true });
  }
}

/** Öffnet nach der nativen Öffnen-Auswahl ein vorhandenes Profil. */
export async function openProfileWithDialog(
  gateway: ProfileGateway,
  dialogs: ProfileDialogAdapter
): Promise<ProfileSession | null> {
  const path = await dialogs.openProfileFile();
  if (!path) {
    return null;
  }
  return ProfileSession.open(gateway, path);
}
