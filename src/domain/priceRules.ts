import { DomainError } from "./errors";
import type { Cents } from "./money";
import {
  clearRetainedPrice,
  effectiveRuleId,
  hasRetainedPrice,
  resolveHighlightPrice,
  retainHighlightPrice
} from "./retention";
import {
  CATEGORY_LABELS,
  type Category,
  type HighlightEvent,
  type PriceRule
} from "./types";

export interface PriceRuleInput {
  category: Category;
  rangeMin: number;
  rangeMax: number;
  pricePerPayerCents: Cents;
  active?: boolean;
}

export type PriceRulePatch = Partial<
  Pick<
    PriceRule,
    "category" | "rangeMin" | "rangeMax" | "pricePerPayerCents" | "active"
  >
>;

export function formatRange(rule: Pick<PriceRule, "rangeMin" | "rangeMax">): string {
  return `${rule.rangeMin}–${rule.rangeMax}`;
}

export function rangesOverlap(
  a: Pick<PriceRule, "rangeMin" | "rangeMax">,
  b: Pick<PriceRule, "rangeMin" | "rangeMax">
): boolean {
  return a.rangeMin <= b.rangeMax && b.rangeMin <= a.rangeMax;
}

export function rangeContains(
  rule: Pick<PriceRule, "rangeMin" | "rangeMax">,
  value: number
): boolean {
  return value >= rule.rangeMin && value <= rule.rangeMax;
}

export function assertValidHighlightValue(value: number): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new DomainError(
      "INVALID_HIGHLIGHT_VALUE",
      "Der Highlight-Wert muss eine nicht negative ganze Zahl sein.",
      { value }
    );
  }
}

/**
 * Prüft eine Preisregel inklusive Grenzen gegen alle vorhandenen Regeln
 * derselben Kategorie – auch gegen inaktive Regeln.
 */
export function validatePriceRuleInput(
  input: PriceRuleInput,
  existingRules: readonly PriceRule[],
  ignoreRuleId?: number
): void {
  if (!Number.isInteger(input.rangeMin) || !Number.isInteger(input.rangeMax)) {
    throw new DomainError(
      "INVALID_RULE_RANGE",
      "Unter- und Obergrenze müssen ganzzahlig sein.",
      { rangeMin: input.rangeMin, rangeMax: input.rangeMax }
    );
  }

  if (input.rangeMin < 0 || input.rangeMax < 0) {
    throw new DomainError(
      "NEGATIVE_RULE_BOUND",
      "Unter- und Obergrenze dürfen nicht negativ sein.",
      { rangeMin: input.rangeMin, rangeMax: input.rangeMax }
    );
  }

  if (input.rangeMin > input.rangeMax) {
    throw new DomainError(
      "INVALID_RULE_RANGE",
      "Die Untergrenze darf nicht größer als die Obergrenze sein.",
      { rangeMin: input.rangeMin, rangeMax: input.rangeMax }
    );
  }

  if (!Number.isInteger(input.pricePerPayerCents)) {
    throw new DomainError(
      "INVALID_PRICE",
      "Der Preis muss ein ganzzahliger Centbetrag sein.",
      { pricePerPayerCents: input.pricePerPayerCents }
    );
  }

  if (input.pricePerPayerCents < 0) {
    throw new DomainError(
      "NEGATIVE_PRICE",
      "Der Preis darf nicht negativ sein.",
      { pricePerPayerCents: input.pricePerPayerCents }
    );
  }

  const overlaps = existingRules.filter(
    (rule) =>
      rule.id !== ignoreRuleId &&
      rule.category === input.category &&
      rangesOverlap(rule, input)
  );

  if (overlaps.length > 0) {
    const label = CATEGORY_LABELS[input.category];
    const colliding = overlaps
      .map((rule) => `${label} ${formatRange(rule)}`)
      .join(", ");
    throw new DomainError(
      "RULE_OVERLAP",
      `Der Bereich ${label} ${formatRange(input)} überschneidet sich mit ${colliding}.`,
      {
        category: input.category,
        rangeMin: input.rangeMin,
        rangeMax: input.rangeMax,
        collidingRuleIds: overlaps.map((rule) => rule.id)
      }
    );
  }
}

export function createPriceRule(
  id: number,
  input: PriceRuleInput,
  existingRules: readonly PriceRule[],
  now = new Date().toISOString()
): PriceRule {
  validatePriceRuleInput(input, existingRules);

  return {
    id,
    category: input.category,
    rangeMin: input.rangeMin,
    rangeMax: input.rangeMax,
    pricePerPayerCents: input.pricePerPayerCents,
    active: input.active ?? true,
    createdAt: now,
    updatedAt: now
  };
}

export function updatePriceRule(
  rule: PriceRule,
  patch: PriceRulePatch,
  existingRules: readonly PriceRule[],
  now = new Date().toISOString()
): PriceRule {
  const merged: PriceRule = { ...rule, ...patch };
  validatePriceRuleInput(merged, existingRules, rule.id);

  return { ...merged, updatedAt: now };
}

export function activeRulesMatching(
  category: Category,
  value: number,
  rules: readonly PriceRule[]
): PriceRule[] {
  return rules.filter(
    (rule) => rule.active && rule.category === category && rangeContains(rule, value)
  );
}

/**
 * Preiszuordnung für ein neues Highlight: ausschließlich aktive Regeln.
 * Kein Treffer => `null`. Mehrere Treffer => Fehler, keine stille Auswahl.
 */
export function assignRuleForNewHighlight(
  category: Category,
  value: number,
  rules: readonly PriceRule[]
): number | null {
  assertValidHighlightValue(value);

  const matches = activeRulesMatching(category, value, rules);
  if (matches.length === 0) {
    return null;
  }
  if (matches.length > 1) {
    throw new DomainError(
      "AMBIGUOUS_PRICE_RULE",
      `Mehrere aktive Preisregeln passen auf ${CATEGORY_LABELS[category]} ${value}.`,
      { category, value, ruleIds: matches.map((rule) => rule.id) }
    );
  }
  return matches[0].id;
}

/**
 * Neuberechnung der Zuordnung eines bestehenden Highlights.
 *
 * Eine bereits zugeordnete, noch existierende Regel bleibt maßgeblich, wenn
 * ihr Bereich den Wert enthält – auch wenn sie inaktiv ist. Andernfalls wird
 * genau eine aktive Regel gesucht.
 */
export function reassignHighlightRule(
  currentRuleId: number | null,
  category: Category,
  value: number,
  rules: readonly PriceRule[]
): number | null {
  assertValidHighlightValue(value);

  if (currentRuleId !== null) {
    const current = rules.find((rule) => rule.id === currentRuleId);
    if (current && current.category === category && rangeContains(current, value)) {
      return current.id;
    }
  }

  return assignRuleForNewHighlight(category, value, rules);
}

/**
 * Wertet ein einzelnes Highlight gegen den aktuellen Regelbestand neu aus.
 * Eine vorhandene Preis-Beibehaltung wird dabei beendet.
 */
function recalculateHighlight(
  highlight: HighlightEvent,
  rules: readonly PriceRule[]
): HighlightEvent {
  const cleared = clearRetainedPrice(highlight);
  return {
    ...cleared,
    ruleId: reassignHighlightRule(
      cleared.ruleId,
      cleared.category,
      cleared.numericValue,
      rules
    )
  };
}

/**
 * Wertet sämtliche Highlights gegen den aktuellen Regelbestand neu aus.
 *
 * Eine vollständige Neuberechnung beendet bewusst jede temporäre
 * Preis-Beibehaltung: Zuvor beibehaltene Highlights werden wieder nach den
 * dann aktuellen Regeln bewertet.
 */
export function recalculateHighlights(
  highlights: readonly HighlightEvent[],
  rules: readonly PriceRule[]
): HighlightEvent[] {
  return highlights.map((highlight) => recalculateHighlight(highlight, rules));
}

/**
 * Wertet nur Highlights ohne beibehaltenen Preis neu aus. Beibehaltene
 * Highlights bleiben unverändert. Das wird beim Hinzufügen neuer Regeln
 * genutzt, damit eine neue Regel keine bestehende Preis-Beibehaltung beendet.
 */
export function recalculateNonRetainedHighlights(
  highlights: readonly HighlightEvent[],
  rules: readonly PriceRule[]
): HighlightEvent[] {
  return highlights.map((highlight) =>
    hasRetainedPrice(highlight)
      ? highlight
      : recalculateHighlight(highlight, rules)
  );
}

/** Strategie für Änderungen an bestehenden Preisregeln. */
export type RuleChangeStrategy = "recalculate" | "retain";

export interface RuleChangeResult {
  rules: PriceRule[];
  highlights: HighlightEvent[];
  affectedHighlightIds: number[];
  strategy: RuleChangeStrategy;
}

interface EffectiveOutcome {
  ruleId: number | null;
  pricePerPayerCents: number | null;
}

function effectiveOutcome(
  highlight: HighlightEvent,
  rules: readonly PriceRule[]
): EffectiveOutcome {
  const resolved = resolveHighlightPrice(highlight, rules);
  return resolved
    ? {
        ruleId: resolved.ruleId,
        pricePerPayerCents: resolved.pricePerPayerCents
      }
    : { ruleId: null, pricePerPayerCents: null };
}

function outcomesEqual(a: EffectiveOutcome, b: EffectiveOutcome): boolean {
  return (
    a.ruleId === b.ruleId &&
    a.pricePerPayerCents === b.pricePerPayerCents
  );
}

/**
 * Ein Highlight ist betroffen, wenn sich seine effektive Preiszuordnung
 * (Regel und Preis) durch eine vollständige Neuberechnung tatsächlich ändern
 * würde. Reine Änderungen an Feldern ohne Auswirkung auf Regel oder Preis
 * gelten bewusst nicht als Betroffenheit.
 */
function isAffectedByRuleChange(
  highlight: HighlightEvent,
  oldRules: readonly PriceRule[],
  newRules: readonly PriceRule[]
): boolean {
  const before = effectiveOutcome(highlight, oldRules);
  const after = effectiveOutcome(
    recalculateHighlight(highlight, newRules),
    newRules
  );
  return !outcomesEqual(before, after);
}

function affectedHighlightIds(
  highlights: readonly HighlightEvent[],
  oldRules: readonly PriceRule[],
  newRules: readonly PriceRule[]
): number[] {
  return highlights
    .filter((highlight) => isAffectedByRuleChange(highlight, oldRules, newRules))
    .map((highlight) => highlight.id);
}

/**
 * Wendet die gewählte Strategie auf die betroffenen Highlights an.
 *
 * - Ohne betroffene Highlights bleiben alle Highlights unverändert. Dann ist
 *   keine Beibehaltungsentscheidung erforderlich.
 * - `recalculate` rechnet alle Highlights neu, einschließlich zuvor
 *   beibehaltener.
 * - `retain` hält für betroffene Highlights die bisherige Preiszuordnung fest.
 *   Bereits beibehaltene Preise werden dabei nicht überschrieben. Hatte ein
 *   betroffenes Highlight bisher keinen gültigen Preis, wird es nach den neuen
 *   Regeln zugeordnet, weil es nichts zu beibehalten gibt.
 */
function applyRuleChangeStrategy(
  highlights: readonly HighlightEvent[],
  oldRules: readonly PriceRule[],
  newRules: readonly PriceRule[],
  affectedIds: readonly number[],
  strategy: RuleChangeStrategy
): HighlightEvent[] {
  if (affectedIds.length === 0) {
    return [...highlights];
  }

  if (strategy === "recalculate") {
    return recalculateHighlights(highlights, newRules);
  }

  const affectedSet = new Set(affectedIds);
  return highlights.map((highlight) => {
    if (!affectedSet.has(highlight.id)) {
      return highlight;
    }
    if (hasRetainedPrice(highlight)) {
      return highlight;
    }
    if (resolveHighlightPrice(highlight, oldRules) === null) {
      return recalculateHighlight(highlight, newRules);
    }
    return retainHighlightPrice(highlight, oldRules);
  });
}

/**
 * Ändert eine Preisregel und wendet die gewählte Strategie auf bestehende
 * Highlights an. Die Betroffenheit wird anhand der tatsächlichen Auswirkung
 * einer vollständigen Neuberechnung ermittelt.
 */
export function applyPriceRuleUpdate(
  rules: readonly PriceRule[],
  highlights: readonly HighlightEvent[],
  ruleId: number,
  patch: PriceRulePatch,
  strategy: RuleChangeStrategy = "recalculate",
  now = new Date().toISOString()
): RuleChangeResult {
  const rule = rules.find((candidate) => candidate.id === ruleId);
  if (!rule) {
    throw new DomainError("NOT_FOUND", "Die Preisregel wurde nicht gefunden.", {
      ruleId
    });
  }

  const updated = updatePriceRule(rule, patch, rules, now);
  const nextRules = rules.map((candidate) =>
    candidate.id === ruleId ? updated : candidate
  );
  const affectedIds = affectedHighlightIds(highlights, rules, nextRules);

  return {
    rules: nextRules,
    highlights: applyRuleChangeStrategy(
      highlights,
      rules,
      nextRules,
      affectedIds,
      strategy
    ),
    affectedHighlightIds: affectedIds,
    strategy
  };
}

/**
 * Aktiviert oder deaktiviert eine Preisregel und wendet die gewählte Strategie
 * auf bestehende Highlights an.
 */
export function applyPriceRuleActivation(
  rules: readonly PriceRule[],
  highlights: readonly HighlightEvent[],
  ruleId: number,
  active: boolean,
  strategy: RuleChangeStrategy = "recalculate",
  now = new Date().toISOString()
): RuleChangeResult {
  const rule = rules.find((candidate) => candidate.id === ruleId);
  if (!rule) {
    throw new DomainError("NOT_FOUND", "Die Preisregel wurde nicht gefunden.", {
      ruleId
    });
  }

  if (active) {
    validatePriceRuleInput(rule, rules, ruleId);
  }

  const updated: PriceRule = { ...rule, active, updatedAt: now };
  const nextRules = rules.map((candidate) =>
    candidate.id === ruleId ? updated : candidate
  );
  const affectedIds = affectedHighlightIds(highlights, rules, nextRules);

  return {
    rules: nextRules,
    highlights: applyRuleChangeStrategy(
      highlights,
      rules,
      nextRules,
      affectedIds,
      strategy
    ),
    affectedHighlightIds: affectedIds,
    strategy
  };
}

export type RuleDeletionStrategy =
  | "delete-highlights"
  | "keep-highlights"
  | "keep-prices";

export interface RuleDeletionResult {
  rules: PriceRule[];
  highlights: HighlightEvent[];
  affectedHighlightIds: number[];
  deletedHighlightIds: number[];
}

/**
 * Ein Highlight ist von einer Regel-Löschung betroffen, wenn es die Regel
 * aktuell referenziert oder wenn sein Wert im Bereich der Regel liegt –
 * unabhängig davon, ob es aktuell zugeordnet ist.
 */
function isAffectedByDeletion(
  highlight: HighlightEvent,
  rule: PriceRule
): boolean {
  return (
    highlight.ruleId === rule.id ||
    effectiveRuleId(highlight) === rule.id ||
    (highlight.category === rule.category &&
      rangeContains(rule, highlight.numericValue))
  );
}

/**
 * Löscht eine Preisregel und wendet die gewählte Strategie auf die
 * betroffenen Highlights an.
 *
 * - `delete-highlights`: Betroffene Highlights und die Regel werden gelöscht.
 *   Nicht betroffene Highlights bleiben unverändert.
 * - `keep-highlights`: Die Regel wird gelöscht; betroffene Highlights werden
 *   gegen die verbleibenden Regeln neu bewertet. Nicht betroffene Highlights
 *   bleiben unverändert.
 * - `keep-prices`: Die Regel wird gelöscht; betroffene Highlights behalten
 *   ihre bisherige Preiszuordnung und ihren bisherigen Preis. Nicht betroffene
 *   Highlights bleiben unverändert.
 */
export function applyRuleDeletion(
  rules: readonly PriceRule[],
  highlights: readonly HighlightEvent[],
  ruleId: number,
  strategy: RuleDeletionStrategy
): RuleDeletionResult {
  const rule = rules.find((candidate) => candidate.id === ruleId);
  if (!rule) {
    throw new DomainError("NOT_FOUND", "Die Preisregel wurde nicht gefunden.", {
      ruleId
    });
  }

  const affected = highlights.filter((highlight) =>
    isAffectedByDeletion(highlight, rule)
  );
  const affectedIds = affected.map((highlight) => highlight.id);
  const affectedSet = new Set(affectedIds);
  const remainingRules = rules.filter(
    (candidate) => candidate.id !== ruleId
  );

  let nextHighlights: HighlightEvent[];
  if (strategy === "delete-highlights") {
    nextHighlights = highlights.filter(
      (highlight) => !affectedSet.has(highlight.id)
    );
  } else if (strategy === "keep-highlights") {
    nextHighlights = highlights.map((highlight) =>
      affectedSet.has(highlight.id)
        ? recalculateHighlight(highlight, remainingRules)
        : highlight
    );
  } else {
    nextHighlights = highlights.map((highlight) => {
      if (!affectedSet.has(highlight.id)) {
        return highlight;
      }

      const detachedRuleId =
        highlight.ruleId === ruleId ? null : highlight.ruleId;

      if (hasRetainedPrice(highlight)) {
        return highlight.ruleId === ruleId
          ? { ...highlight, ruleId: null }
          : highlight;
      }

      if (resolveHighlightPrice(highlight, rules) === null) {
        return highlight.ruleId === ruleId
          ? { ...highlight, ruleId: null }
          : highlight;
      }

      return {
        ...retainHighlightPrice(highlight, rules),
        ruleId: detachedRuleId
      };
    });
  }

  return {
    rules: remainingRules,
    highlights: nextHighlights,
    affectedHighlightIds: affectedIds,
    deletedHighlightIds:
      strategy === "delete-highlights" ? affectedIds : []
  };
}
