/**
 * Lokale PDF-Ablage.
 *
 * Die Oberfläche kennt nur diesen Adapter. Produktiv wird zuerst ein nativer
 * Speichern-Dialog geöffnet; anschließend schreibt ein schmales Tauri-Kommando
 * die Bytes plattformunabhängig an den gewählten Pfad.
 */
import { describeError } from "./errors";

export interface PdfSaveRequest {
  fileName: string;
  bytes: Uint8Array;
}

export interface PdfExportAdapter {
  /**
   * Speichert ein PDF. Liefert den gewählten Pfad oder `null`, wenn der
   * Benutzer den Dialog abgebrochen hat.
   */
  save(request: PdfSaveRequest): Promise<string | null>;
}

export const PDF_FILTER: { name: string; extensions: string[] }[] = [
  { name: "PDF-Dokument", extensions: ["pdf"] }
];

function ensurePdfExtension(path: string): string {
  return path.toLowerCase().endsWith(".pdf") ? path : `${path}.pdf`;
}

export const tauriPdfExportAdapter: PdfExportAdapter = {
  async save({ fileName, bytes }) {
    if (bytes.length === 0) {
      throw new Error("Das erzeugte PDF enthält keine Daten.");
    }

    const { save } = await import("@tauri-apps/plugin-dialog");
    const selected = await save({
      title: "PDF speichern",
      defaultPath: fileName,
      filters: [...PDF_FILTER]
    });
    if (!selected) {
      return null;
    }

    const path = ensurePdfExtension(selected);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("pdf_save", {
        request: {
          path,
          bytes: Array.from(bytes)
        }
      });
      return path;
    } catch (error) {
      throw new Error(describeError(error));
    }
  }
};
