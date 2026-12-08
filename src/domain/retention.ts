import type { Cents } from "./money";
import type { Category, HighlightEvent, PriceRule } from "./types";

/**
 * Aufgelöste Preiszuordnung eines Highlights.
 *
 * `retained` kennzeichnet eine temporär beibehaltene Zuordnung. In diesem Fall
 * stammen `ruleId`, `pricePerPayerCents` und die Regelmerkmale aus der
 * Momentaufnahme am Highlight und nicht aus dem aktuellen Regelbestand.
 */
export interface ResolvedHighlightPrice {
  ruleId: number | null;
  pricePerPayerCents: Cents;
  category: Category;
  rangeMin: number | null;
  rangeMax: number | null;
  retained: boolean;
}

/**
 * Ein Highlight gilt als beibehalten, sobald ein Preis-Snapshot vorhanden ist.
 * Bewusst wird auf `null`/`undefined` geprüft, damit auch ein Preis von 0
 * gültig bleibt.
 */
export function hasRetainedPrice(highlight: HighlightEvent): boolean {
  return (
    highlight.retainedPricePerPayerCents !== null &&
    highlight.retainedPricePerPayerCents !== undefined
  );
}

/**
 * Preiszuordnung, die für Abrechnung und Statistik maßgeblich ist.
 *
 * Eine beibehaltene Zuordnung hat Vorrang – auch dann, wenn die ursprüngliche
 * Regel zwischenzeitlich geändert oder gelöscht wurde.
 */
export function effectiveRuleId(highlight: HighlightEvent): number | null {
  if (hasRetainedPrice(highlight)) {
    return highlight.retainedRuleId ?? null;
  }
  return highlight.ruleId;
}

/**
 * Löst den für ein Highlight gültigen Preis auf.
 *
 * - Beibehaltene Highlights verwenden ihre Momentaufnahme und benötigen keine
 *   passende Regel im aktuellen Bestand.
 * - Reguläre Highlights verwenden ausschließlich eine vorhandene Regel mit
 *   passender Kategorie.
 * - Ohne gültige Zuordnung wird `null` geliefert.
 */
export function resolveHighlightPrice(
  highlight: HighlightEvent,
  rules: readonly PriceRule[]
): ResolvedHighlightPrice | null {
  if (hasRetainedPrice(highlight)) {
    return {
      ruleId: highlight.retainedRuleId ?? null,
      pricePerPayerCents: highlight.retainedPricePerPayerCents as Cents,
      category: highlight.category,
      rangeMin: highlight.retainedRangeMin ?? null,
      rangeMax: highlight.retainedRangeMax ?? null,
      retained: true
    };
  }

  if (highlight.ruleId === null) {
    return null;
  }

  const rule = rules.find((candidate) => candidate.id === highlight.ruleId);
  if (!rule || rule.category !== highlight.category) {
    return null;
  }

  return {
    ruleId: rule.id,
    pricePerPayerCents: rule.pricePerPayerCents,
    category: rule.category,
    rangeMin: rule.rangeMin,
    rangeMax: rule.rangeMax,
    retained: false
  };
}

/**
 * Hält die aktuell gültige Preiszuordnung eines Highlights fest.
 *
 * Grundlage ist der effektiv gültige Preis. Dadurch bleibt eine bereits
 * beibehaltene Zuordnung auch bei einer weiteren Änderung unverändert, statt
 * versehentlich den neuen Regelpreis zu übernehmen.
 */
export function retainHighlightPrice(
  highlight: HighlightEvent,
  rules: readonly PriceRule[],
  retainedAt = new Date().toISOString()
): HighlightEvent {
  const resolved = resolveHighlightPrice(highlight, rules);
  if (!resolved) {
    return highlight;
  }

  return {
    ...highlight,
    retainedPricePerPayerCents: resolved.pricePerPayerCents,
    retainedRuleId: resolved.ruleId,
    retainedRangeMin: resolved.rangeMin,
    retainedRangeMax: resolved.rangeMax,
    retainedCategory: resolved.category,
    retainedAt
  };
}

/**
 * Hält für alle passenden Highlights die aktuelle Preiszuordnung fest.
 * Nicht passende Highlights bleiben unverändert.
 */
export function retainHighlightPrices(
  highlights: readonly HighlightEvent[],
  rules: readonly PriceRule[],
  predicate: (highlight: HighlightEvent) => boolean,
  retainedAt = new Date().toISOString()
): HighlightEvent[] {
  return highlights.map((highlight) =>
    predicate(highlight)
      ? retainHighlightPrice(highlight, rules, retainedAt)
      : highlight
  );
}

/**
 * Entfernt eine beibehaltene Preiszuordnung. Das Highlight wird anschließend
 * wieder ausschließlich über `ruleId` und den aktuellen Regelbestand bewertet.
 */
export function clearRetainedPrice(highlight: HighlightEvent): HighlightEvent {
  return {
    ...highlight,
    retainedPricePerPayerCents: null,
    retainedRuleId: null,
    retainedRangeMin: null,
    retainedRangeMax: null,
    retainedCategory: null,
    retainedAt: null
  };
}
