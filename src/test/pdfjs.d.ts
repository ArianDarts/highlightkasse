/**
 * Minimale Typdeklaration für den Node-Legacy-Build von pdf.js.
 *
 * pdfjs-dist liefert seine Typen nur für den Paketwurzel-Import aus. Die
 * Tests verwenden bewusst den Legacy-Build, weil er ohne Browser-Canvas in
 * Node/jsdom läuft.
 */
declare module "pdfjs-dist/legacy/build/pdf.mjs" {
  interface PdfTextItem {
    str: string;
  }

  interface PdfTextContent {
    items: PdfTextItem[];
  }

  interface PdfPageProxy {
    getTextContent(): Promise<PdfTextContent>;
  }

  interface PdfDocumentProxy {
    numPages: number;
    getPage(pageNumber: number): Promise<PdfPageProxy>;
  }

  export function getDocument(options: {
    data: Uint8Array;
    disableWorker?: boolean;
    useSystemFonts?: boolean;
  }): { promise: Promise<PdfDocumentProxy> };
}
