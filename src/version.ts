import packageJson from "../package.json";

/**
 * Einzige Quelle der angezeigten Anwendungsversion.
 *
 * `package.json`, `src-tauri/Cargo.toml` und `src-tauri/tauri.conf.json`
 * werden beim Release gemeinsam angehoben; die Oberfläche liest den Wert
 * direkt aus `package.json`, damit keine zweite Angabe auseinanderläuft.
 */
export const APP_VERSION: string = packageJson.version;
