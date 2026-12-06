import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Tauri expects a fixed dev-server port and must not clear the terminal output.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"]
    }
  },
  build: {
    // pdfmake (inklusive eingebetteter Roboto-Schrift) liegt bewusst in einem
    // eigenen, erst beim PDF-Export geladenen Chunk. Die Größe des Chunks ist
    // daher erwartet und beeinflusst den Start der Anwendung nicht.
    chunkSizeWarningLimit: 1800
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false
  }
});
