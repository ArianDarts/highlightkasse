import { DomainError } from "./errors";
import type { Cents } from "./money";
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
 * Wertet sämtliche Highlights gegen den aktuellen Regelbestand neu aus.
 */
export function recalculateHighlights(
  highlights: readonly HighlightEvent[],
  rules: readonly PriceRule[]
): HighlightEvent[] {
  return highlights.map((highlight) => ({
    ...highlight,
    ruleId: reassignHighlightRule(
      highlight.ruleId,
      highlight.category,
      highlight.numericValue,
      rules
    )
  }));
}

export type RuleDeletionStrategy = "delete-highlights" | "keep-highlights";

export interface RuleDeletionResult {
  rules: PriceRule[];
  highlights: HighlightEvent[];
  affectedHighlightIds: number[];
  deletedHighlightIds: number[];
}

/**
 * Löscht eine Preisregel und wendet die gewählte Strategie auf die
 * betroffenen Highlights an. „Betroffen“ heißt: gleiche Kategorie und
 * konkreter Wert im Bereich der gelöschten Regel – unabhängig von der
 * aktuellen Zuordnung.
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

  const affected = highlights.filter(
    (highlight) =>
      highlight.category === rule.category &&
      rangeContains(rule, highlight.numericValue)
  );
  const affectedHighlightIds = affected.map((highlight) => highlight.id);
  const affectedSet = new Set(affectedHighlightIds);

  const remaining =
    strategy === "delete-highlights"
      ? highlights.filter((highlight) => !affectedSet.has(highlight.id))
      : [...highlights];

  const remainingRules = rules.filter((candidate) => candidate.id !== ruleId);

  return {
    rules: remainingRules,
    highlights: recalculateHighlights(remaining, remainingRules),
    affectedHighlightIds,
    deletedHighlightIds:
      strategy === "delete-highlights" ? affectedHighlightIds : []
  };
}
