/**
 * Native Datei-Dialoge für portable `.hkc`-Profile.
 *
 * Die Tauri-Plugin-Aufrufe werden erst zur Laufzeit importiert. Dadurch bleibt
 * der reine Vite-Build und der Testlauf ohne Tauri-Laufzeit lauffähig, und die
 * Oberfläche kann für Tests einen austauschbaren Adapter einsetzen.
 */
export interface ProfileDialogAdapter {
  /** Zeigt einen nativen Speichern-Dialog und liefert den gewählten Pfad. */
  saveProfileFile(defaultFileName: string): Promise<string | null>;
  /** Zeigt einen nativen Öffnen-Dialog und liefert den gewählten Pfad. */
  openProfileFile(): Promise<string | null>;
  /** Fragt ausdrücklich, ob eine vorhandene Datei ersetzt werden darf. */
  confirmOverwrite(path: string): Promise<boolean>;
}

const HKC_FILTER = [{ name: "Highlightkasse", extensions: ["hkc"] }];

export const tauriProfileDialogs: ProfileDialogAdapter = {
  async saveProfileFile(defaultFileName: string): Promise<string | null> {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const selected = await save({
      title: "Neue Mannschaft speichern",
      defaultPath: defaultFileName,
      filters: HKC_FILTER
    });
    return selected ?? null;
  },

  async openProfileFile(): Promise<string | null> {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const selected = await open({
      title: "Bestehende Mannschaft öffnen",
      multiple: false,
      directory: false,
      filters: HKC_FILTER
    });
    if (Array.isArray(selected)) {
      return selected[0] ?? null;
    }
    return selected ?? null;
  },

  async confirmOverwrite(path: string): Promise<boolean> {
    const { confirm } = await import("@tauri-apps/plugin-dialog");
    return confirm(
      `Die Datei „${path}“ existiert bereits. Soll sie ersetzt werden? Vorher wird eine Sicherungskopie angelegt.`,
      {
        title: "Vorhandene Datei ersetzen",
        kind: "warning",
        okLabel: "Ersetzen",
        cancelLabel: "Abbrechen"
      }
    );
  }
};
