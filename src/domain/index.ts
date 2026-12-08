/**
 * Fachliche Domain-Schicht.
 *
 * Enthält Geldformatierung, Preisregeln, Mitglieder und Snapshots, Spieltage,
 * Highlight-Ereignisse sowie die zentrale Beitrags- und Statistikberechnung.
 * Diese Schicht bleibt frei von UI- und Datenbankabhängigkeiten.
 *
 * Die `season`-Funktionen bilden die zentrale, unveränderliche Fassade.
 * Darunterliegende Hilfsfunktionen werden nur gezielt exportiert, um
 * Namenskonflikte zu vermeiden.
 */
export * from "./errors";
export * from "./money";
export * from "./types";
export * from "./billing";
export * from "./statistics";
export * from "./overview";
export * from "./preview";
export {
  clearRetainedPrice,
  effectiveRuleId,
  hasRetainedPrice,
  resolveHighlightPrice,
  retainHighlightPrice,
  retainHighlightPrices
} from "./retention";
export type { ResolvedHighlightPrice } from "./retention";

export {
  activeRulesMatching,
  applyPriceRuleActivation,
  applyPriceRuleUpdate,
  applyRuleDeletion,
  assignRuleForNewHighlight,
  assertValidHighlightValue,
  createPriceRule,
  formatRange,
  rangeContains,
  rangesOverlap,
  reassignHighlightRule,
  recalculateHighlights,
  recalculateNonRetainedHighlights,
  validatePriceRuleInput
} from "./priceRules";
export type {
  PriceRuleInput,
  PriceRulePatch,
  RuleChangeResult,
  RuleChangeStrategy,
  RuleDeletionResult,
  RuleDeletionStrategy
} from "./priceRules";

export {
  buildGameDaySnapshot,
  isThrowerEligible,
  makeThrower,
  resolveThrowerName,
  updateMemberDetails
} from "./members";
export type { MemberDetailsPatch } from "./members";

export { applyMemberDeletion } from "./memberDeletion";
export type {
  MemberDeletionResult,
  MemberDeletionStrategy
} from "./memberDeletion";

export {
  deleteGameDayCascade,
  nextGameDayPosition,
  updateDoubleBillingMode,
  updateGameDayDetails
} from "./gameDays";
export type {
  CreateGameDayInput,
  GameDayDeletionResult,
  UpdateGameDayInput
} from "./gameDays";

export { validateEventConfiguration } from "./highlights";
export type {
  DoubleShortlegInput,
  HighlightContext,
  SingleHighlightInput
} from "./highlights";

export * from "./season";
