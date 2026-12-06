import { beforeEach, describe, expect, it, vi } from "vitest";

const tauriMocks = vi.hoisted(() => ({
  save: vi.fn(),
  invoke: vi.fn()
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ save: tauriMocks.save }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: tauriMocks.invoke }));

import { tauriPdfExportAdapter } from "../pdfExport";

const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

describe("PDF-Ablage über Tauri", () => {
  beforeEach(() => {
    tauriMocks.save.mockReset();
    tauriMocks.invoke.mockReset();
  });

  it("ergänzt die .pdf-Endung und schreibt die Bytes über pdf_save", async () => {
    tauriMocks.save.mockResolvedValue("/tmp/auswertung");
    tauriMocks.invoke.mockResolvedValue(undefined);

    const path = await tauriPdfExportAdapter.save({
      fileName: "auswertung.pdf",
      bytes: PDF_BYTES
    });

    expect(path).toBe("/tmp/auswertung.pdf");
    expect(tauriMocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "PDF speichern",
        defaultPath: "auswertung.pdf",
        filters: [{ name: "PDF-Dokument", extensions: ["pdf"] }]
      })
    );
    expect(tauriMocks.invoke).toHaveBeenCalledWith("pdf_save", {
      request: {
        path: "/tmp/auswertung.pdf",
        bytes: Array.from(PDF_BYTES)
      }
    });
  });

  it("akzeptiert eine bereits vorhandene Großschreibungs-Endung", async () => {
    tauriMocks.save.mockResolvedValue("/tmp/BERICHT.PDF");
    tauriMocks.invoke.mockResolvedValue(undefined);

    const path = await tauriPdfExportAdapter.save({
      fileName: "bericht.pdf",
      bytes: PDF_BYTES
    });

    expect(path).toBe("/tmp/BERICHT.PDF");
  });

  it("liefert null, wenn der Speichern-Dialog abgebrochen wird", async () => {
    tauriMocks.save.mockResolvedValue(null);

    const path = await tauriPdfExportAdapter.save({
      fileName: "bericht.pdf",
      bytes: PDF_BYTES
    });

    expect(path).toBeNull();
    expect(tauriMocks.invoke).not.toHaveBeenCalled();
  });

  it("lehnt leere PDF-Daten ohne Dialog ab", async () => {
    await expect(
      tauriPdfExportAdapter.save({
        fileName: "bericht.pdf",
        bytes: new Uint8Array()
      })
    ).rejects.toThrow("Das erzeugte PDF enthält keine Daten.");
    expect(tauriMocks.save).not.toHaveBeenCalled();
  });

  it("meldet einen fehlerhaften Exportpfad verständlich", async () => {
    tauriMocks.save.mockResolvedValue("/nicht/vorhanden/bericht.pdf");
    tauriMocks.invoke.mockRejectedValue({
      code: "INVALID_EXPORT_PATH",
      message: "Der Zielordner „/nicht/vorhanden“ existiert nicht."
    });

    await expect(
      tauriPdfExportAdapter.save({
        fileName: "bericht.pdf",
        bytes: PDF_BYTES
      })
    ).rejects.toThrow(
      "Der Zielordner „/nicht/vorhanden“ existiert nicht."
    );
  });
});
