import { DomainError } from "./errors";
import {
  calculateGameDayBilling,
  calculateSeasonBilling,
  type MemberAmount,
  type RuleAmount
} from "./billing";
import {
  applyMemberDeletion,
  type MemberDeletionStrategy
} from "./memberDeletion";
import {
  applyPriceRuleActivation,
  applyPriceRuleUpdate,
  applyRuleDeletion,
  assignRuleForNewHighlight,
  reassignHighlightRule,
  type PriceRulePatch,
  type RuleChangeStrategy,
  type RuleDeletionStrategy
} from "./priceRules";
import {
  archiveMember,
  setGameDayDoubleBillingMode
} from "./season";
import type {
  ArchiveOption,
  Category,
  DoubleBillingMode,
  PriceRule,
  Season
} from "./types";

export interface BillingSnapshot {
  totalCents: number;
  memberTotals: MemberAmount[];
  byCategory: Record<Category, number>;
  byRule: RuleAmount[];
  incomplete: boolean;
}

export interface PriceChangePreview {
  affectedHighlightIds: number[];
  affectedGameDayIds: number[];
  before: BillingSnapshot;
  after: BillingSnapshot;
  totalDeltaCents: number;
}

function snapshot(season: Season): BillingSnapshot {
  const billing = calculateSeasonBilling(season);
  return {
    totalCents: billing.totalCents,
    memberTotals: billing.memberTotals,
    byCategory: billing.byCategory,
    byRule: billing.byRule,
    incomplete: billing.incomplete
  };
}

function sortedUnique(values: readonly number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

function gameDayIdsForHighlights(
  season: Season,
  highlightIds: readonly number[]
): number[] {
  const ids = new Set(highlightIds);
  return sortedUnique(
    season.highlights
      .filter((highlight) => ids.has(highlight.id))
      .map((highlight) => highlight.gameDayId)
  );
}

export interface MemberArchivePreview {
  option: ArchiveOption;
  affectedGameDayIds: number[];
  beforeTotalCents: number;
  afterTotalCents: number;
  totalDeltaCents: number;
  memberBeforeCents: number;
  memberAfterCents: number;
  memberDeltaCents: number;
}

function amountForMember(
  amounts: readonly MemberAmount[],
  memberId: number
): number {
  return amounts.find((amount) => amount.memberId === memberId)?.cents ?? 0;
}

/**
 * Zeigt vor dem Archivieren die tatsächlich veränderten Spieltage und die
 * Beitragsauswirkung. Die fachliche Änderung selbst wird über `archiveMember`
 * berechnet; die Oberfläche dupliziert keine Archivierungsregeln.
 */
export function previewMemberArchive(
  season: Season,
  memberId: number,
  option: ArchiveOption
): MemberArchivePreview {
  const before = calculateSeasonBilling(season);
  const afterSeason = archiveMember(season, memberId, option);
  const after = calculateSeasonBilling(afterSeason);

  const beforeSnapshots = new Map(
    season.gameDayMembers
      .filter((snapshot) => snapshot.memberId === memberId)
      .map((snapshot) => [snapshot.gameDayId, snapshot.isLiable])
  );
  const afterSnapshots = new Map(
    afterSeason.gameDayMembers
      .filter((snapshot) => snapshot.memberId === memberId)
      .map((snapshot) => [snapshot.gameDayId, snapshot.isLiable])
  );

  const affectedGameDayIds = season.gameDays
    .map((gameDay) => gameDay.id)
    .filter(
      (gameDayId) =>
        beforeSnapshots.get(gameDayId) !== afterSnapshots.get(gameDayId)
    )
    .sort((a, b) => a - b);

  const memberBeforeCents = amountForMember(before.memberTotals, memberId);
  const memberAfterCents = amountForMember(after.memberTotals, memberId);

  return {
    option,
    affectedGameDayIds,
    beforeTotalCents: before.totalCents,
    afterTotalCents: after.totalCents,
    totalDeltaCents: after.totalCents - before.totalCents,
    memberBeforeCents,
    memberAfterCents,
    memberDeltaCents: memberAfterCents - memberBeforeCents
  };
}

export interface MemberDeletionPreview {
  strategy: MemberDeletionStrategy;
  /** Highlights, an denen das Mitglied als Werfer beteiligt war. */
  affectedHighlightIds: number[];
  /** Nur bei `delete-highlights` gefüllt. */
  deletedHighlightIds: number[];
  affectedGameDayIds: number[];
  beforeTotalCents: number;
  afterTotalCents: number;
  totalDeltaCents: number;
  memberBeforeCents: number;
  memberAfterCents: number;
  memberDeltaCents: number;
  beforeIncomplete: boolean;
  afterIncomplete: boolean;
  removedSnapshotCount: number;
  detachedThrowerCount: number;
}

/**
 * Zeigt vor der endgültigen Mitgliedslöschung die Auswirkungen der gewählten
 * Variante. Die Vorschau verwendet exakt dieselbe Kernfunktion wie die spätere
 * Löschung, damit betroffene Highlights, Spieltage und Summen übereinstimmen.
 */
export function previewMemberDeletion(
  season: Season,
  memberId: number,
  strategy: MemberDeletionStrategy
): MemberDeletionPreview {
  const before = snapshot(season);
  const result = applyMemberDeletion(season, memberId, strategy);
  const after = snapshot(result.season);

  const memberBeforeCents = amountForMember(before.memberTotals, memberId);
  const memberAfterCents = amountForMember(after.memberTotals, memberId);

  return {
    strategy,
    affectedHighlightIds: sortedUnique(result.affectedHighlightIds),
    deletedHighlightIds: sortedUnique(result.deletedHighlightIds),
    affectedGameDayIds: sortedUnique(result.affectedGameDayIds),
    beforeTotalCents: before.totalCents,
    afterTotalCents: after.totalCents,
    totalDeltaCents: after.totalCents - before.totalCents,
    memberBeforeCents,
    memberAfterCents,
    memberDeltaCents: memberAfterCents - memberBeforeCents,
    beforeIncomplete: before.incomplete,
    afterIncomplete: after.incomplete,
    removedSnapshotCount: result.removedSnapshotCount,
    detachedThrowerCount: result.detachedThrowerCount
  };
}

/**
 * Zeigt vor dem Speichern die Auswirkungen einer Preis- oder Bereichsänderung:
 * betroffene Highlights und Spieltage sowie die finanzielle Veränderung.
 *
 * Die Vorschau verwendet exakt dieselbe Kernfunktion wie die spätere Änderung,
 * damit Betroffenheit und Summen der gewählten Strategie entsprechen.
 */
export function previewPriceRuleUpdate(
  season: Season,
  ruleId: number,
  patch: PriceRulePatch,
  strategy: RuleChangeStrategy = "recalculate"
): PriceChangePreview {
  const before = snapshot(season);
  const result = applyPriceRuleUpdate(
    season.priceRules,
    season.highlights,
    ruleId,
    patch,
    strategy
  );
  const after = snapshot({
    ...season,
    priceRules: result.rules,
    highlights: result.highlights
  });

  return {
    affectedHighlightIds: sortedUnique(result.affectedHighlightIds),
    affectedGameDayIds: gameDayIdsForHighlights(
      season,
      result.affectedHighlightIds
    ),
    before,
    after,
    totalDeltaCents: after.totalCents - before.totalCents
  };
}

/**
 * Zeigt vor dem Aktivieren oder Deaktivieren die Auswirkungen auf betroffene
 * Highlights, Spieltage und Summen.
 */
export function previewPriceRuleActivation(
  season: Season,
  ruleId: number,
  active: boolean,
  strategy: RuleChangeStrategy = "recalculate"
): PriceChangePreview {
  const before = snapshot(season);
  const result = applyPriceRuleActivation(
    season.priceRules,
    season.highlights,
    ruleId,
    active,
    strategy
  );
  const after = snapshot({
    ...season,
    priceRules: result.rules,
    highlights: result.highlights
  });

  return {
    affectedHighlightIds: sortedUnique(result.affectedHighlightIds),
    affectedGameDayIds: gameDayIdsForHighlights(
      season,
      result.affectedHighlightIds
    ),
    before,
    after,
    totalDeltaCents: after.totalCents - before.totalCents
  };
}

/**
 * Zeigt vor dem Löschen einer Preisregel die Auswirkungen der gewählten
 * Strategie auf Highlights, Spieltage und Summen.
 */
export function previewPriceRuleDeletion(
  season: Season,
  ruleId: number,
  strategy: RuleDeletionStrategy
): PriceChangePreview {
  const before = snapshot(season);
  const result = applyRuleDeletion(
    season.priceRules,
    season.highlights,
    ruleId,
    strategy
  );
  const after = snapshot({
    ...season,
    priceRules: result.rules,
    highlights: result.highlights
  });

  return {
    affectedHighlightIds: sortedUnique(result.affectedHighlightIds),
    affectedGameDayIds: gameDayIdsForHighlights(
      season,
      result.affectedHighlightIds
    ),
    before,
    after,
    totalDeltaCents: after.totalCents - before.totalCents
  };
}

function getGameDayOrThrow(season: Season, gameDayId: number) {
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

export interface GameDayDeletionPreview {
  gameDayId: number;
  highlightCount: number;
  doubleShortlegCount: number;
  snapshotCount: number;
  totalCents: number;
  /** Nur echte Erfassungsdaten lösen eine zusätzliche Warnung aus. */
  hasData: boolean;
}

/**
 * Zeigt vor dem endgültigen Löschen, welche Daten der Spieltag enthält.
 * Die eigentliche Löschung erfolgt über die Datenbank-Kaskade.
 */
export function previewGameDayDeletion(
  season: Season,
  gameDayId: number
): GameDayDeletionPreview {
  const gameDay = getGameDayOrThrow(season, gameDayId);
  const highlights = season.highlights.filter(
    (highlight) => highlight.gameDayId === gameDayId
  );
  const snapshots = season.gameDayMembers.filter(
    (snapshot) => snapshot.gameDayId === gameDayId
  );
  const billing = calculateGameDayBilling(
    gameDay,
    season.gameDayMembers,
    season.highlights,
    season.priceRules
  );

  return {
    gameDayId,
    highlightCount: highlights.length,
    doubleShortlegCount: highlights.filter(
      (highlight) => highlight.eventType === "double"
    ).length,
    snapshotCount: snapshots.length,
    totalCents: billing.totalCents,
    hasData: highlights.length > 0
  };
}

export interface DoubleBillingChangePreview {
  gameDayId: number;
  mode: DoubleBillingMode;
  doubleShortlegCount: number;
  beforeTotalCents: number;
  afterTotalCents: number;
  totalDeltaCents: number;
}

/**
 * Zeigt die Auswirkung einer Änderung der Doppel-Shortleg-Option auf den
 * Gesamtbetrag des Spieltags. Die eigentliche Änderung erfolgt über
 * `setGameDayDoubleBillingMode`.
 */
export function previewDoubleBillingModeChange(
  season: Season,
  gameDayId: number,
  mode: DoubleBillingMode
): DoubleBillingChangePreview {
  const gameDay = getGameDayOrThrow(season, gameDayId);
  const before = calculateGameDayBilling(
    gameDay,
    season.gameDayMembers,
    season.highlights,
    season.priceRules
  );

  const afterSeason = setGameDayDoubleBillingMode(season, gameDayId, mode);
  const afterGameDay = getGameDayOrThrow(afterSeason, gameDayId);
  const after = calculateGameDayBilling(
    afterGameDay,
    afterSeason.gameDayMembers,
    afterSeason.highlights,
    afterSeason.priceRules
  );

  return {
    gameDayId,
    mode,
    doubleShortlegCount: season.highlights.filter(
      (highlight) =>
        highlight.gameDayId === gameDayId &&
        highlight.eventType === "double"
    ).length,
    beforeTotalCents: before.totalCents,
    afterTotalCents: after.totalCents,
    totalDeltaCents: after.totalCents - before.totalCents
  };
}

export interface HighlightRulePreview {
  ruleId: number | null;
  rule: PriceRule | null;
}

function resolveRulePreview(
  season: Season,
  ruleId: number | null
): HighlightRulePreview {
  if (ruleId === null) {
    return { ruleId: null, rule: null };
  }
  const rule = season.priceRules.find(
    (candidate) => candidate.id === ruleId
  );
  return rule ? { ruleId: rule.id, rule } : { ruleId: null, rule: null };
}

/**
 * Preiszuordnung, die ein neues Highlight erhalten würde. Es werden
 * ausschließlich aktive Regeln berücksichtigt.
 */
export function previewNewHighlightRule(
  season: Season,
  category: Category,
  value: number
): HighlightRulePreview {
  return resolveRulePreview(
    season,
    assignRuleForNewHighlight(category, value, season.priceRules)
  );
}

/**
 * Preiszuordnung, die ein bestehendes Highlight nach einer Wertänderung
 * erhalten würde (inklusive Beibehaltung einer inaktiven Regel).
 */
export function previewHighlightValueChange(
  season: Season,
  eventId: number,
  value: number
): HighlightRulePreview {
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

  return resolveRulePreview(
    season,
    reassignHighlightRule(
      event.ruleId,
      event.category,
      value,
      season.priceRules
    )
  );
}
