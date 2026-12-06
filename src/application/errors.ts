import { DomainError } from "../domain";

/**
 * Liefert eine verständliche deutsche Fehlermeldung.
 *
 * Tauri lehnt `invoke`-Aufrufe mit dem serialisierten `CommandError`-Objekt
 * (`{ code, message }`) ab, das kein `Error`-Exemplar ist. Beide Formen werden
 * hier einheitlich behandelt.
 */
export function describeError(error: unknown): string {
  if (error instanceof DomainError || error instanceof Error) {
    return error.message;
  }
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.length > 0) {
      return message;
    }
  }
  if (typeof error === "string" && error.length > 0) {
    return error;
  }
  return "Unbekannter Fehler.";
}
