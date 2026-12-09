import { DomainError } from "./errors";
import {
  createGameDay as createGameDayRecord,
  deleteGameDayCascade,
  nextGameDayPosition,
  reorderGameDays as reorderGameDaysRecord,
  updateDoubleBillingMode as updateDoubleBillingModeRecord,
  updateGameDayDetails,
  type UpdateGameDayInput
} from "./gameDays";
import {
  createDoubleShortleg as createDoubleShortlegRecord,
  createSingleHighlight as createSingleHighlightRecord,
  updateHighlightThrowers,
  updateHighlightValue as updateHighlightValueRecord,
  validateEventConfiguration,
  type DoubleShortlegInput,
  type SingleHighlightInput
} from "./highlights";
import {
  applyArchiveToSnapshots,
  archiveMember as archiveMemberRecord,
  buildGameDaySnapshot,
  createMember as createMemberRecord,
  getMemberOrThrow,
  reactivateMember as reactivateMemberRecord,
  renameMember as renameMemberRecord,
  updateMemberDetails,
  type MemberDetailsPatch
} from "./members";
import {
  deleteMember as deleteMemberRecord,
  type MemberDeletionStrategy
} from "./memberDeletion";
import {
  applyPriceRuleActivation,
  applyPriceRuleUpdate,
  applyRuleDeletion,
  assertValidHighlightValue,
  createPriceRule as createPriceRuleRecord,
  recalculateNonRetainedHighlights,
  type PriceRuleInput,
  type PriceRulePatch,
  type RuleChangeStrategy,
  type RuleDeletionStrategy
} from "./priceRules";
import type {
  Category,
  DoubleBillingMode,
  EventType,
  GameDay,
  HighlightEvent,
  Season,
  TeamProfile,
  VenueType
} from "./types";

export function nextId(items: readonly { id: number }[]): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

function assertUniqueId(
  items: readonly { id: number }[],
  id: number,
  label: string
): void {
  if (items.some((item) => item.id === id)) {
    throw new DomainError(
      "INVALID_INPUT",
      `${label} mit der ID ${id} existiert bereits.`,
      { id }
    );
  }
}

export interface CreateTeamProfileInput {
  id?: number;
  profileName: string;
  seasonLabel?: string | null;
  defaultDoubleBillingMode?: DoubleBillingMode;
  createdAt?: string;
  updatedAt?: string;
}

export function createTeamProfile(
  input: CreateTeamProfileInput,
  now = new Date().toISOString()
): TeamProfile {
  const profileName = input.profileName.trim();
  if (profileName.length === 0) {
    throw new DomainError("INVALID_INPUT", "Der Profilname ist Pflicht.");
  }

  return {
    id: input.id ?? 1,
    profileName,
    seasonLabel: input.seasonLabel ?? null,
    currency: "EUR",
    defaultDoubleBillingMode: input.defaultDoubleBillingMode ?? "exempt_both",
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now
  };
}

/**
 * Benennt die Mannschaft um. Der Speicherort der `.hkc`-Datei und die
 * Saisonbezeichnung bleiben unverändert; nur der interne Profilname wird
 * ersetzt.
 */
export function renameTeamProfile(
  season: Season,
  profileName: string,
  now = new Date().toISOString()
): Season {
  const trimmed = profileName.trim();
  if (trimmed.length === 0) {
    throw new DomainError("INVALID_INPUT", "Der Profilname ist Pflicht.");
  }

  return {
    ...season,
    profile: {
      ...season.profile,
      profileName: trimmed,
      updatedAt: now
    }
  };
}

export function createSeason(profile: TeamProfile): Season {
  return {
    profile,
    members: [],
    gameDays: [],
    gameDayMembers: [],
    priceRules: [],
    highlights: []
  };
}

export interface AddMemberInput {
  id?: number;
  displayName: string;
  createdAt?: string;
  notes?: string | null;
}

export function addMember(season: Season, input: AddMemberInput): Season {
  const id = input.id ?? nextId(season.members);
  assertUniqueId(season.members, id, "Ein Mitglied");
  const member = createMemberRecord({
    id,
    displayName: input.displayName,
    createdAt: input.createdAt,
    notes: input.notes
  });

  return { ...season, members: [...season.members, member] };
}

export function renameMember(
  season: Season,
  memberId: number,
  displayName: string
): Season {
  const member = getMemberOrThrow(season.members, memberId);
  const renamed = renameMemberRecord(member, displayName);

  return {
    ...season,
    members: season.members.map((candidate) =>
      candidate.id === memberId ? renamed : candidate
    )
  };
}

/**
 * Ändert Name und/oder Notiz eines Mitglieds. Die Historie bereits
 * angelegter Spieltage bleibt unverändert.
 */
export function updateMember(
  season: Season,
  memberId: number,
  patch: MemberDetailsPatch
): Season {
  const member = getMemberOrThrow(season.members, memberId);
  const updated = updateMemberDetails(member, patch);

  return {
    ...season,
    members: season.members.map((candidate) =>
      candidate.id === memberId ? updated : candidate
    )
  };
}

/**
 * Archiviert ein Mitglied. Option A setzt die Beitragspflicht für alle
 * bestehenden Spieltage; Option B lässt bestehende Spieltage unverändert.
 */
export function archiveMember(
  season: Season,
  memberId: number,
  option: "A" | "B",
  archivedAt = new Date().toISOString()
): Season {
  const member = getMemberOrThrow(season.members, memberId);
  const archived = archiveMemberRecord(member, option, archivedAt);
  const snapshots = applyArchiveToSnapshots(
    season.gameDayMembers,
    archived,
    option,
    season.gameDays.map((gameDay) => gameDay.id),
    archivedAt
  );

  return {
    ...season,
    members: season.members.map((candidate) =>
      candidate.id === memberId ? archived : candidate
    ),
    gameDayMembers: snapshots
  };
}

export function reactivateMember(
  season: Season,
  memberId: number,
  reactivatedAt = new Date().toISOString()
): Season {
  const member = getMemberOrThrow(season.members, memberId);
  const reactivated = reactivateMemberRecord(member, reactivatedAt);

  return {
    ...season,
    members: season.members.map((candidate) =>
      candidate.id === memberId ? reactivated : candidate
    )
  };
}

/**
 * Löscht ein Mitglied endgültig. Die beiden Varianten unterscheiden sich nur
 * darin, ob die zugehörigen Highlights mitgelöscht oder mit historischem
 * Werfernamen behalten werden. Die Beitragspflicht-Snapshots des Mitglieds
 * werden in beiden Varianten entfernt.
 */
export function deleteMember(
  season: Season,
  memberId: number,
  strategy: MemberDeletionStrategy,
  deletedAt = new Date().toISOString()
): Season {
  return deleteMemberRecord(season, memberId, strategy, deletedAt);
}

export interface AddGameDayInput {
  id?: number;
  position?: number;
  name: string;
  date?: string | null;
  opponent?: string | null;
  venueType?: VenueType | null;
  startTime?: string | null;
  note?: string | null;
  doubleBillingMode?: DoubleBillingMode;
  createdAt?: string;
}

export function addGameDay(
  season: Season,
  input: AddGameDayInput
): Season {
  const id = input.id ?? nextId(season.gameDays);
  assertUniqueId(season.gameDays, id, "Ein Spieltag");
  const position = input.position ?? nextGameDayPosition(season.gameDays);

  if (season.gameDays.some((gameDay) => gameDay.position === position)) {
    throw new DomainError(
      "DUPLICATE_POSITION",
      `Die Position ${position} ist bereits vergeben.`,
      { position }
    );
  }

  const gameDay = createGameDayRecord({
    id,
    position,
    name: input.name,
    doubleBillingMode:
      input.doubleBillingMode ?? season.profile.defaultDoubleBillingMode,
    date: input.date,
    opponent: input.opponent,
    venueType: input.venueType,
    startTime: input.startTime,
    note: input.note,
    createdAt: input.createdAt
  });

  const snapshots = buildGameDaySnapshot(
    id,
    season.members,
    gameDay.createdAt
  );

  return {
    ...season,
    gameDays: [...season.gameDays, gameDay],
    gameDayMembers: [...season.gameDayMembers, ...snapshots]
  };
}

/**
 * Ändert die Doppel-Shortleg-Option eines Spieltags und übernimmt sie als
 * neue Voreinstellung für danach angelegte Spieltage. Beiträge werden immer
 * aus den aktuellen Daten abgeleitet, daher ist keine gespeicherte
 * Neuberechnung nötig.
 */
export function setGameDayDoubleBillingMode(
  season: Season,
  gameDayId: number,
  mode: DoubleBillingMode
): Season {
  const gameDay = getGameDayOrThrow(season, gameDayId);
  const now = new Date().toISOString();
  const updated = updateDoubleBillingModeRecord(gameDay, mode, now);

  return {
    ...season,
    profile: {
      ...season.profile,
      defaultDoubleBillingMode: mode,
      updatedAt: now
    },
    gameDays: season.gameDays.map((candidate) =>
      candidate.id === gameDayId ? updated : candidate
    )
  };
}

/**
 * Ändert ausschließlich die Beitragspflicht eines Mitglieds an einem Spieltag.
 *
 * Der vorhandene `GameDayMember`-Snapshot bleibt in allen übrigen Feldern
 * unverändert. Andere Spieltage, Mitglieder, Highlights und Preiszuordnungen
 * bleiben vollständig unberührt. Nicht beitragspflichtige Mitglieder dürfen
 * weiterhin als Werfer auftreten; die Beitragspflicht wirkt ausschließlich in
 * der Abrechnung.
 */
export function setGameDayMemberLiability(
  season: Season,
  gameDayId: number,
  memberId: number,
  isLiable: boolean
): Season {
  getGameDayOrThrow(season, gameDayId);

  const index = season.gameDayMembers.findIndex(
    (snapshot) =>
      snapshot.gameDayId === gameDayId && snapshot.memberId === memberId
  );
  if (index < 0) {
    throw new DomainError(
      "NOT_FOUND",
      "Der Beitragspflicht-Snapshot des Mitglieds für diesen Spieltag wurde nicht gefunden.",
      { gameDayId, memberId }
    );
  }

  const gameDayMembers = [...season.gameDayMembers];
  gameDayMembers[index] = {
    ...gameDayMembers[index],
    isLiable
  };

  return { ...season, gameDayMembers };
}

/**
 * Ändert Name und optionale Angaben eines Spieltags. Die Reihenfolge und die
 * Doppel-Shortleg-Option bleiben unverändert.
 */
export function updateGameDay(
  season: Season,
  gameDayId: number,
  patch: UpdateGameDayInput
): Season {
  const gameDay = getGameDayOrThrow(season, gameDayId);
  const updated = updateGameDayDetails(gameDay, patch);

  return {
    ...season,
    gameDays: season.gameDays.map((candidate) =>
      candidate.id === gameDayId ? updated : candidate
    )
  };
}

/**
 * Verschiebt einen Spieltag um eine Position nach oben oder unten. Die
 * Reihenfolge dient nur der Übersicht und beeinflusst keine Berechnung.
 */
export function moveGameDay(
  season: Season,
  gameDayId: number,
  direction: -1 | 1
): Season {
  const ordered = [...season.gameDays].sort(
    (a, b) => a.position - b.position
  );
  const index = ordered.findIndex((gameDay) => gameDay.id === gameDayId);
  if (index < 0) {
    throw new DomainError("NOT_FOUND", "Der Spieltag wurde nicht gefunden.", {
      gameDayId
    });
  }

  const target = index + direction;
  if (target < 0 || target >= ordered.length) {
    return season;
  }

  const reordered = [...ordered];
  [reordered[index], reordered[target]] = [
    reordered[target],
    reordered[index]
  ];

  return reorderGameDays(
    season,
    reordered.map((gameDay) => gameDay.id)
  );
}

export function reorderGameDays(
  season: Season,
  orderedIds: readonly number[]
): Season {
  return {
    ...season,
    gameDays: reorderGameDaysRecord(season.gameDays, orderedIds)
  };
}

export function deleteGameDay(season: Season, gameDayId: number): Season {
  const result = deleteGameDayCascade(
    gameDayId,
    season.gameDays,
    season.gameDayMembers,
    season.highlights
  );

  return {
    ...season,
    gameDays: result.gameDays,
    gameDayMembers: result.gameDayMembers,
    highlights: result.highlights
  };
}

export interface AddPriceRuleInput extends PriceRuleInput {
  id?: number;
}

export function addPriceRule(
  season: Season,
  input: AddPriceRuleInput
): Season {
  const id = input.id ?? nextId(season.priceRules);
  assertUniqueId(season.priceRules, id, "Eine Preisregel");
  const rule = createPriceRuleRecord(
    id,
    input,
    season.priceRules
  );
  const priceRules = [...season.priceRules, rule];

  return {
    ...season,
    priceRules,
    highlights: recalculateNonRetainedHighlights(
      season.highlights,
      priceRules
    )
  };
}

export function updatePriceRule(
  season: Season,
  ruleId: number,
  patch: PriceRulePatch,
  strategy: RuleChangeStrategy = "recalculate"
): Season {
  const result = applyPriceRuleUpdate(
    season.priceRules,
    season.highlights,
    ruleId,
    patch,
    strategy
  );

  return {
    ...season,
    priceRules: result.rules,
    highlights: result.highlights
  };
}

export function setPriceRuleActive(
  season: Season,
  ruleId: number,
  active: boolean,
  strategy: RuleChangeStrategy = "recalculate"
): Season {
  const result = applyPriceRuleActivation(
    season.priceRules,
    season.highlights,
    ruleId,
    active,
    strategy
  );

  return {
    ...season,
    priceRules: result.rules,
    highlights: result.highlights
  };
}

export function deletePriceRule(
  season: Season,
  ruleId: number,
  strategy: RuleDeletionStrategy
): Season {
  const result = applyRuleDeletion(
    season.priceRules,
    season.highlights,
    ruleId,
    strategy
  );

  return {
    ...season,
    priceRules: result.rules,
    highlights: result.highlights
  };
}

export interface AddSingleHighlightInput extends SingleHighlightInput {
  id?: number;
}

export function addSingleHighlight(
  season: Season,
  input: AddSingleHighlightInput
): Season {
  const gameDay = getGameDayOrThrow(season, input.gameDayId);
  const id = input.id ?? nextId(season.highlights);
  assertUniqueId(season.highlights, id, "Ein Highlight");
  const event = createSingleHighlightRecord(
    id,
    input,
    {
      members: season.members,
      snapshots: season.gameDayMembers.filter(
        (snapshot) => snapshot.gameDayId === gameDay.id
      ),
      rules: season.priceRules
    }
  );

  return { ...season, highlights: [...season.highlights, event] };
}

export interface AddDoubleShortlegInput extends DoubleShortlegInput {
  id?: number;
}

export function addDoubleShortleg(
  season: Season,
  input: AddDoubleShortlegInput
): Season {
  const gameDay = getGameDayOrThrow(season, input.gameDayId);
  const id = input.id ?? nextId(season.highlights);
  assertUniqueId(season.highlights, id, "Ein Highlight");
  const event = createDoubleShortlegRecord(
    id,
    input,
    {
      members: season.members,
      snapshots: season.gameDayMembers.filter(
        (snapshot) => snapshot.gameDayId === gameDay.id
      ),
      rules: season.priceRules
    }
  );

  return { ...season, highlights: [...season.highlights, event] };
}

export interface AddHighlightsInput {
  gameDayId: number;
  category: Category;
  eventType: EventType;
  numericValue: number;
  /** Ein Werfer bei `single`, genau zwei verschiedene Werfer bei `double`. */
  throwerMemberIds: readonly number[];
  /** Anzahl eigenständiger Ereignisse. Standard: 1. */
  count?: number;
}

/**
 * Legt mehrere identische Highlights in einem Vorgang an.
 *
 * Jedes Ereignis erhält eine eigene ID und wird über die bestehende
 * Einzelanlage erzeugt. Dadurch gelten unverändert alle Werfer-, Wert- und
 * Preisregelprüfungen. Die Eingaben werden vor der Erzeugung validiert; bei
 * einem Fehler wird kein neuer Saisonstand zurückgegeben.
 */
export function addHighlights(
  season: Season,
  input: AddHighlightsInput
): Season {
  const count = input.count ?? 1;
  assertValidHighlightCount(count);
  getGameDayOrThrow(season, input.gameDayId);
  assertValidHighlightValue(input.numericValue);
  validateEventConfiguration(
    input.category,
    input.eventType,
    input.throwerMemberIds
  );

  let next = season;
  for (let index = 0; index < count; index += 1) {
    next =
      input.eventType === "single"
        ? addSingleHighlight(next, {
            gameDayId: input.gameDayId,
            category: input.category,
            numericValue: input.numericValue,
            throwerMemberId: input.throwerMemberIds[0]
          })
        : addDoubleShortleg(next, {
            gameDayId: input.gameDayId,
            numericValue: input.numericValue,
            throwerMemberIds: input.throwerMemberIds
          });
  }

  return next;
}

function assertValidHighlightCount(count: number): void {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new DomainError(
      "INVALID_INPUT",
      "Die Anzahl muss eine positive ganze Zahl sein.",
      { count }
    );
  }
}

export function updateHighlightValue(
  season: Season,
  eventId: number,
  numericValue: number
): Season {
  const event = getHighlightOrThrow(season, eventId);
  const updated = updateHighlightValueRecord(
    event,
    numericValue,
    season.priceRules
  );

  return {
    ...season,
    highlights: season.highlights.map((candidate) =>
      candidate.id === eventId ? updated : candidate
    )
  };
}

export function updateSingleHighlightThrower(
  season: Season,
  eventId: number,
  memberId: number
): Season {
  const event = getHighlightOrThrow(season, eventId);
  if (event.eventType !== "single") {
    throw new DomainError(
      "INVALID_INPUT",
      "Dieses Ereignis ist kein Einzel-Highlight."
    );
  }
  const updated = updateHighlightThrowers(event, [memberId], {
    members: season.members,
    snapshots: season.gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId === event.gameDayId
    ),
    rules: season.priceRules
  });

  return {
    ...season,
    highlights: season.highlights.map((candidate) =>
      candidate.id === eventId ? updated : candidate
    )
  };
}

export function updateDoubleHighlightThrowers(
  season: Season,
  eventId: number,
  memberIds: readonly number[]
): Season {
  const event = getHighlightOrThrow(season, eventId);
  if (event.eventType !== "double") {
    throw new DomainError(
      "INVALID_INPUT",
      "Dieses Ereignis ist kein Doppel-Shortleg."
    );
  }
  const updated = updateHighlightThrowers(event, memberIds, {
    members: season.members,
    snapshots: season.gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId === event.gameDayId
    ),
    rules: season.priceRules
  });

  return {
    ...season,
    highlights: season.highlights.map((candidate) =>
      candidate.id === eventId ? updated : candidate
    )
  };
}

export function deleteHighlight(season: Season, eventId: number): Season {
  if (!season.highlights.some((highlight) => highlight.id === eventId)) {
    throw new DomainError(
      "NOT_FOUND",
      "Das Highlight wurde nicht gefunden.",
      { eventId }
    );
  }
  return {
    ...season,
    highlights: season.highlights.filter(
      (highlight) => highlight.id !== eventId
    )
  };
}

function getGameDayOrThrow(season: Season, gameDayId: number): GameDay {
  const gameDay = season.gameDays.find(
    (candidate) => candidate.id === gameDayId
  );
  if (!gameDay) {
    throw new DomainError("NOT_FOUND", "Der Spieltag wurde nicht gefunden.", {
      gameDayId
    });
  }
  return gameDay;
}

function getHighlightOrThrow(
  season: Season,
  eventId: number
): HighlightEvent {
  const event = season.highlights.find(
    (candidate) => candidate.id === eventId
  );
  if (!event) {
    throw new DomainError(
      "NOT_FOUND",
      "Das Highlight wurde nicht gefunden.",
      { eventId }
    );
  }
  return event;
}
