/**
 * Lokale Liste zuletzt geöffneter Profile.
 *
 * Die Liste ist reine Bedienkomfort-Information. Sie enthält keine
 * Saison-Daten und ist zum Öffnen einer `.hkc`-Datei nicht erforderlich.
 * Bei fehlendem oder defektem Speicher wird die Anwendung weiterhin
 * vollständig funktionsfähig betrieben.
 */
export interface RecentProfileEntry {
  path: string;
  profileName: string;
  seasonLabel: string | null;
  /** ISO-Zeitstempel des letzten Öffnens. */
  lastOpenedAt: string;
}

export interface RecentProfileStore {
  load(): RecentProfileEntry[];
  record(entry: RecentProfileEntry): RecentProfileEntry[];
  /**
   * Aktualisiert Name und Saisonbezeichnung eines bereits bekannten Eintrags,
   * ohne Reihenfolge oder Öffnungszeitpunkt zu verändern.
   */
  updateName(
    path: string,
    profileName: string,
    seasonLabel: string | null
  ): RecentProfileEntry[];
  remove(path: string): RecentProfileEntry[];
}

const STORAGE_KEY = "highlightkasse.recentProfiles.v1";
const MAX_ENTRIES = 6;

function isValidEntry(value: unknown): value is RecentProfileEntry {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.path === "string" &&
    entry.path.length > 0 &&
    typeof entry.profileName === "string" &&
    (entry.seasonLabel === null || typeof entry.seasonLabel === "string") &&
    typeof entry.lastOpenedAt === "string"
  );
}

function normalize(value: unknown): RecentProfileEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const result: RecentProfileEntry[] = [];
  for (const item of value) {
    if (!isValidEntry(item) || seen.has(item.path)) {
      continue;
    }
    seen.add(item.path);
    result.push(item);
    if (result.length >= MAX_ENTRIES) {
      break;
    }
  }
  return result;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function createRecentProfileStore(
  storage: StorageLike | null
): RecentProfileStore {
  let cache: RecentProfileEntry[] | null = null;

  const read = (): RecentProfileEntry[] => {
    if (cache) {
      return cache;
    }
    if (!storage) {
      cache = [];
      return cache;
    }
    try {
      const raw = storage.getItem(STORAGE_KEY);
      cache = raw ? normalize(JSON.parse(raw)) : [];
    } catch {
      cache = [];
    }
    return cache;
  };

  const write = (entries: RecentProfileEntry[]): RecentProfileEntry[] => {
    cache = entries;
    if (storage) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(entries));
      } catch {
        // Speicher voll oder nicht verfügbar: Die Sitzung bleibt nutzbar.
      }
    }
    return entries;
  };

  return {
    load: read,
    record(entry: RecentProfileEntry): RecentProfileEntry[] {
      const remaining = read().filter(
        (candidate) => candidate.path !== entry.path
      );
      return write([entry, ...remaining].slice(0, MAX_ENTRIES));
    },
    updateName(
      path: string,
      profileName: string,
      seasonLabel: string | null
    ): RecentProfileEntry[] {
      return write(
        read().map((entry) =>
          entry.path === path
            ? { ...entry, profileName, seasonLabel }
            : entry
        )
      );
    },
    remove(path: string): RecentProfileEntry[] {
      return write(read().filter((candidate) => candidate.path !== path));
    }
  };
}

/** Produktivspeicher; fällt bei blockiertem `localStorage` auf Speicher zurück. */
export function createBrowserRecentProfileStore(): RecentProfileStore {
  try {
    if (typeof window !== "undefined") {
      return createRecentProfileStore(window.localStorage);
    }
  } catch {
    // z. B. restriktive Datenschutzeinstellungen
  }
  return createRecentProfileStore(null);
}
