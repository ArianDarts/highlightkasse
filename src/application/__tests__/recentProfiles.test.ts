import { describe, expect, it } from "vitest";
import {
  createRecentProfileStore,
  type RecentProfileEntry
} from "../recentProfiles";

function entry(path: string): RecentProfileEntry {
  return {
    path,
    profileName: `Mannschaft ${path}`,
    seasonLabel: "2026/27",
    lastOpenedAt: "2026-12-05T12:00:00.000Z"
  };
}

function memoryStorage(initial: string | null = null) {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    read: () => value
  };
}

describe("Zuletzt verwendete Profile", () => {
  it("merkt Profile in Reihenfolge und ohne Duplikate", () => {
    const store = createRecentProfileStore(memoryStorage());
    store.record(entry("/a.hkc"));
    store.record(entry("/b.hkc"));
    store.record(entry("/a.hkc"));

    expect(store.load().map((item) => item.path)).toEqual([
      "/a.hkc",
      "/b.hkc"
    ]);
  });

  it("begrenzt die Liste und kann Einträge entfernen", () => {
    const store = createRecentProfileStore(memoryStorage());
    for (let index = 0; index < 10; index += 1) {
      store.record(entry(`/profil-${index}.hkc`));
    }

    expect(store.load()).toHaveLength(6);
    expect(store.load()[0].path).toBe("/profil-9.hkc");

    expect(store.remove("/profil-9.hkc").map((item) => item.path)).not.toContain(
      "/profil-9.hkc"
    );
  });

  it("ignoriert defekte gespeicherte Daten", () => {
    const store = createRecentProfileStore(
      memoryStorage(
        JSON.stringify([
          { path: "", profileName: "ungültig" },
          entry("/gültig.hkc"),
          { ...entry("/gültig.hkc"), profileName: "Duplikat" }
        ])
      )
    );

    expect(store.load()).toEqual([entry("/gültig.hkc")]);
  });

  it("bleibt ohne Speicher nutzbar", () => {
    const store = createRecentProfileStore(memoryStorage("{kein json"));
    store.record(entry("/a.hkc"));
    expect(store.load().map((item) => item.path)).toEqual(["/a.hkc"]);
  });
});
