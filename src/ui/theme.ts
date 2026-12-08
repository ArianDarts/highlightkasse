import { useEffect, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

export const DEFAULT_THEME: Theme = "light";
export const THEME_STORAGE_KEY = "highlightkasse.theme.v1";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export interface ThemeStore {
  load(): Theme;
  save(theme: Theme): void;
}

export interface ThemeManager {
  getTheme(): Theme;
  setTheme(theme: Theme): void;
  toggleTheme(): void;
  subscribe(listener: () => void): () => void;
  /** Liest das gespeicherte Theme erneut ein (z. B. beim Anwendungsstart). */
  initialize(): Theme;
}

function normalizeTheme(value: string | null): Theme {
  return value === "dark" ? "dark" : DEFAULT_THEME;
}

export function createThemeStore(storage: StorageLike | null): ThemeStore {
  return {
    load() {
      if (!storage) {
        return DEFAULT_THEME;
      }
      try {
        return normalizeTheme(storage.getItem(THEME_STORAGE_KEY));
      } catch {
        return DEFAULT_THEME;
      }
    },
    save(theme: Theme) {
      if (!storage) {
        return;
      }
      try {
        storage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // Nicht verfügbarer oder voller Speicher darf die Anwendung nicht
        // blockieren; das Theme gilt dann für die laufende Sitzung.
      }
    }
  };
}

/** Produktivspeicher; fällt bei blockiertem `localStorage` auf Light Mode zurück. */
export function createBrowserThemeStore(): ThemeStore {
  try {
    if (typeof window !== "undefined") {
      return createThemeStore(window.localStorage);
    }
  } catch {
    // z. B. restriktive Datenschutzeinstellungen
  }
  return createThemeStore(null);
}

export function applyTheme(
  theme: Theme,
  root: HTMLElement = document.documentElement
): void {
  root.dataset.theme = theme;
  // Steuert native Eingabeelemente, Dropdowns und Bildlaufleisten.
  root.style.colorScheme = theme;
}

export function createThemeManager(
  store: ThemeStore,
  apply: (theme: Theme) => void = applyTheme
): ThemeManager {
  let theme = store.load();
  const listeners = new Set<() => void>();

  const change = (next: Theme) => {
    const changed = next !== theme;
    theme = next;
    store.save(next);
    apply(next);
    if (changed) {
      listeners.forEach((listener) => listener());
    }
  };

  return {
    getTheme: () => theme,
    setTheme(next: Theme) {
      change(next);
    },
    toggleTheme() {
      change(theme === "dark" ? "light" : "dark");
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    initialize() {
      const next = store.load();
      theme = next;
      apply(next);
      return next;
    }
  };
}

export const browserThemeStore = createBrowserThemeStore();
export const themeManager = createThemeManager(browserThemeStore);

/** Wendet das gespeicherte Theme synchron vor dem ersten Rendern an. */
export function initializeTheme(): Theme {
  return themeManager.initialize();
}

export function useTheme(): Pick<ThemeManager, "setTheme" | "toggleTheme"> & {
  theme: Theme;
} {
  const theme = useSyncExternalStore(
    themeManager.subscribe,
    themeManager.getTheme,
    themeManager.getTheme
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return {
    theme,
    setTheme: themeManager.setTheme,
    toggleTheme: themeManager.toggleTheme
  };
}
