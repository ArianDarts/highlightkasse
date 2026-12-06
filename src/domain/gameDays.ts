import { DomainError } from "./errors";
import type {
  DoubleBillingMode,
  GameDay,
  GameDayMember,
  HighlightEvent,
  VenueType
} from "./types";

export interface CreateGameDayInput {
  id: number;
  position: number;
  name: string;
  doubleBillingMode: DoubleBillingMode;
  date?: string | null;
  opponent?: string | null;
  venueType?: VenueType | null;
  startTime?: string | null;
  note?: string | null;
  createdAt?: string;
}

/** Trimmt optionale Textfelder und behandelt leere Eingaben als „nicht gesetzt“. */
function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function createGameDay(
  input: CreateGameDayInput,
  now = new Date().toISOString()
): GameDay {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new DomainError("INVALID_INPUT", "Der Spieltagsname ist Pflicht.");
  }
  if (!Number.isInteger(input.position) || input.position < 1) {
    throw new DomainError(
      "INVALID_INPUT",
      "Die Spieltags-Position muss eine positive ganze Zahl sein.",
      { position: input.position }
    );
  }

  return {
    id: input.id,
    position: input.position,
    name,
    date: normalizeOptionalText(input.date),
    opponent: normalizeOptionalText(input.opponent),
    venueType: input.venueType ?? null,
    startTime: normalizeOptionalText(input.startTime),
    note: normalizeOptionalText(input.note),
    doubleBillingMode: input.doubleBillingMode,
    createdAt: input.createdAt ?? now,
    updatedAt: now
  };
}

export interface UpdateGameDayInput {
  name?: string;
  date?: string | null;
  opponent?: string | null;
  venueType?: VenueType | null;
  startTime?: string | null;
  note?: string | null;
}

/**
 * Ändert die Stammdaten eines Spieltags. Position und Doppel-Shortleg-Option
 * werden bewusst nicht hier geändert; dafür gibt es eigene Operationen.
 */
export function updateGameDayDetails(
  gameDay: GameDay,
  patch: UpdateGameDayInput,
  now = new Date().toISOString()
): GameDay {
  let name = gameDay.name;
  if (patch.name !== undefined) {
    const trimmed = patch.name.trim();
    if (trimmed.length === 0) {
      throw new DomainError("INVALID_INPUT", "Der Spieltagsname ist Pflicht.");
    }
    name = trimmed;
  }

  if (
    patch.venueType !== undefined &&
    patch.venueType !== null &&
    patch.venueType !== "home" &&
    patch.venueType !== "away"
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Der Spielorttyp muss Heim oder Auswärts sein.",
      { venueType: patch.venueType }
    );
  }

  return {
    ...gameDay,
    name,
    date:
      patch.date === undefined
        ? gameDay.date
        : normalizeOptionalText(patch.date),
    opponent:
      patch.opponent === undefined
        ? gameDay.opponent
        : normalizeOptionalText(patch.opponent),
    venueType:
      patch.venueType === undefined ? gameDay.venueType : patch.venueType,
    startTime:
      patch.startTime === undefined
        ? gameDay.startTime
        : normalizeOptionalText(patch.startTime),
    note:
      patch.note === undefined
        ? gameDay.note
        : normalizeOptionalText(patch.note),
    updatedAt: now
  };
}

export function nextGameDayPosition(gameDays: readonly GameDay[]): number {
  return gameDays.reduce((max, gameDay) => Math.max(max, gameDay.position), 0) + 1;
}

export function updateDoubleBillingMode(
  gameDay: GameDay,
  mode: DoubleBillingMode,
  now = new Date().toISOString()
): GameDay {
  return { ...gameDay, doubleBillingMode: mode, updatedAt: now };
}

/**
 * Ändert die Reihenfolge der Spieltage. Die Reihenfolge dient ausschließlich
 * der Übersicht und hat keinen Einfluss auf Berechnungen.
 */
export function reorderGameDays(
  gameDays: readonly GameDay[],
  orderedIds: readonly number[]
): GameDay[] {
  if (orderedIds.length !== gameDays.length) {
    throw new DomainError(
      "INVALID_INPUT",
      "Die neue Reihenfolge muss alle Spieltage genau einmal enthalten."
    );
  }

  const existingIds = new Set(gameDays.map((gameDay) => gameDay.id));
  const orderedSet = new Set(orderedIds);
  if (
    orderedSet.size !== orderedIds.length ||
    orderedIds.some((id) => !existingIds.has(id))
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Die neue Reihenfolge muss alle Spieltage genau einmal enthalten."
    );
  }

  return orderedIds.map((id, index) => {
    const gameDay = gameDays.find((candidate) => candidate.id === id);
    if (!gameDay) {
      throw new DomainError("NOT_FOUND", "Der Spieltag wurde nicht gefunden.", {
        gameDayId: id
      });
    }
    return { ...gameDay, position: index + 1 };
  });
}

export interface GameDayDeletionResult {
  gameDays: GameDay[];
  gameDayMembers: GameDayMember[];
  highlights: HighlightEvent[];
}

/**
 * Endgültige Löschung eines Spieltags inklusive Snapshot und Highlights.
 * Die verbleibenden Spieltage werden fortlaufend neu nummeriert.
 */
export function deleteGameDayCascade(
  gameDayId: number,
  gameDays: readonly GameDay[],
  gameDayMembers: readonly GameDayMember[],
  highlights: readonly HighlightEvent[]
): GameDayDeletionResult {
  if (!gameDays.some((gameDay) => gameDay.id === gameDayId)) {
    throw new DomainError("NOT_FOUND", "Der Spieltag wurde nicht gefunden.", {
      gameDayId
    });
  }

  const remaining = gameDays
    .filter((gameDay) => gameDay.id !== gameDayId)
    .sort((a, b) => a.position - b.position)
    .map((gameDay, index) => ({ ...gameDay, position: index + 1 }));

  return {
    gameDays: remaining,
    gameDayMembers: gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId !== gameDayId
    ),
    highlights: highlights.filter(
      (highlight) => highlight.gameDayId !== gameDayId
    )
  };
}
