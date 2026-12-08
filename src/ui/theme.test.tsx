/// <reference types="node" />

import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StartView } from "./pages/StartView";
import {
  applyTheme,
  createThemeManager,
  createThemeStore,
  initializeTheme,
  THEME_STORAGE_KEY,
  type Theme
} from "./theme";

const styles = readFileSync("src/styles.css", "utf8");

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
    dump() {
      return Object.fromEntries(values);
    }
  };
}

function renderStart() {
  render(
    <StartView
      onCreateProfile={vi.fn(async () => true)}
      onOpenProfile={vi.fn()}
    />
  );
}

describe("Theme-System", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = "";
    initializeTheme();
  });

  it("verwendet standardmäßig den Light Mode", () => {
    const apply = vi.fn<(theme: Theme) => void>();
    const manager = createThemeManager(createThemeStore(null), apply);

    expect(manager.getTheme()).toBe("light");
    expect(manager.initialize()).toBe("light");
    expect(apply).toHaveBeenCalledWith("light");
  });

  it("wechselt zwischen Light und Dark Mode und speichert die Auswahl", () => {
    const storage = memoryStorage();
    const apply = vi.fn<(theme: Theme) => void>();
    const manager = createThemeManager(createThemeStore(storage), apply);

    manager.toggleTheme();

    expect(manager.getTheme()).toBe("dark");
    expect(storage.dump()).toEqual({ [THEME_STORAGE_KEY]: "dark" });
    expect(apply).toHaveBeenLastCalledWith("dark");

    manager.toggleTheme();

    expect(manager.getTheme()).toBe("light");
    expect(storage.dump()).toEqual({ [THEME_STORAGE_KEY]: "light" });
    expect(apply).toHaveBeenLastCalledWith("light");
  });

  it("stellt das gespeicherte Theme nach einem Neustart wieder her", () => {
    const storage = memoryStorage({ [THEME_STORAGE_KEY]: "dark" });
    const manager = createThemeManager(createThemeStore(storage), vi.fn());

    expect(manager.initialize()).toBe("dark");
    expect(manager.getTheme()).toBe("dark");
  });

  it("ignoriert ungültige gespeicherte Theme-Werte", () => {
    const storage = memoryStorage({ [THEME_STORAGE_KEY]: "neon" });
    const manager = createThemeManager(createThemeStore(storage), vi.fn());

    expect(manager.initialize()).toBe("light");
  });

  it("startet die Startansicht im Light Mode und schaltet auf Dark Mode um", async () => {
    const user = userEvent.setup();
    renderStart();

    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(document.documentElement.style.colorScheme).toBe("light");

    const darkToggle = screen.getByRole("button", {
      name: "Dark Mode aktivieren"
    });
    expect(darkToggle).toHaveTextContent("Dark Mode");

    await user.click(darkToggle);

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(
      screen.getByRole("button", { name: "Light Mode aktivieren" })
    ).toHaveTextContent("Light Mode");

    await user.click(
      screen.getByRole("button", { name: "Light Mode aktivieren" })
    );

    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("stellt die gespeicherte Auswahl in der Startansicht wieder her", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    expect(initializeTheme()).toBe("dark");

    renderStart();

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(
      screen.getByRole("button", { name: "Light Mode aktivieren" })
    ).toBeInTheDocument();
  });

  it("definiert beide Themes über denselben zentralen Token-Satz", () => {
    const darkTheme = styles.slice(
      styles.indexOf(':root[data-theme="dark"]')
    );
    const tokens = [
      "--bg",
      "--surface",
      "--surface-muted",
      "--text",
      "--muted",
      "--border",
      "--border-strong",
      "--accent",
      "--accent-soft",
      "--warning-bg",
      "--danger-bg",
      "--overlay"
    ];

    tokens.forEach((token) => {
      expect(darkTheme).toContain(`${token}:`);
    });
    expect(darkTheme).toContain("color-scheme: dark");
  });

  it("wendet das Theme direkt auf das Dokument an", () => {
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    applyTheme("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});
