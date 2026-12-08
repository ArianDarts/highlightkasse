import {
  effectiveRuleId,
  hasRetainedPrice
} from "./retention";
import type { Category, Season } from "./types";

export interface RuleCount {
  ruleId: number;
  count: number;
}

export interface MemberCount {
  memberId: number;
  count: number;
}

export interface GameDayCount {
  gameDayId: number;
  count: number;
}

export interface HighlightStatistics {
  totalHighlights: number;
  singleHighlights: number;
  doubleShortlegs: number;
  byCategory: Record<Category, number>;
  byRule: RuleCount[];
  byThrower: MemberCount[];
  byGameDay: GameDayCount[];
  unassignedEventIds: number[];
  unassignedCount: number;
}

export interface HighlightStatisticsFilter {
  gameDayId?: number;
  category?: Category;
  memberId?: number;
}

function filterHighlights(
  season: Season,
  filter: HighlightStatisticsFilter = {}
) {
  return season.highlights.filter((event) => {
    if (
      filter.gameDayId !== undefined &&
      event.gameDayId !== filter.gameDayId
    ) {
      return false;
    }
    if (filter.category !== undefined && event.category !== filter.category) {
      return false;
    }
    if (
      filter.memberId !== undefined &&
      !event.throwers.some((thrower) => thrower.memberId === filter.memberId)
    ) {
      return false;
    }
    return true;
  });
}

function emptyCategoryCounts(): Record<Category, number> {
  return { highscore: 0, highfinish: 0, shortleg: 0 };
}

/**
 * Highlight-Anzahlen und persönliche Statistiken.
 *
 * Ein Doppel-Shortleg zählt in der Gesamtstatistik genau einmal, in der
 * persönlichen Statistik für beide Werfer jeweils einmal.
 */
export function calculateHighlightStatistics(
  season: Season,
  filter: HighlightStatisticsFilter = {}
): HighlightStatistics {
  const events = filterHighlights(season, filter);

  const byCategory: Record<Category, number> = emptyCategoryCounts();
  const byRule = new Map<number, number>();
  const byThrower = new Map<number, number>();
  const byGameDay = new Map<number, number>();
  const unassignedEventIds: number[] = [];

  let singleHighlights = 0;
  let doubleShortlegs = 0;

  for (const event of events) {
    byCategory[event.category] += 1;

    if (event.eventType === "single") {
      singleHighlights += 1;
    } else {
      doubleShortlegs += 1;
    }

    const ruleId = effectiveRuleId(event);
    if (ruleId === null) {
      unassignedEventIds.push(event.id);
    } else {
      byRule.set(ruleId, (byRule.get(ruleId) ?? 0) + 1);
    }

    byGameDay.set(
      event.gameDayId,
      (byGameDay.get(event.gameDayId) ?? 0) + 1
    );

    for (const thrower of event.throwers) {
      // Historische Werfer nach einer Mitgliedslöschung haben keinen
      // Mitgliedsbezug mehr. Das Highlight bleibt in den Gesamtzahlen
      // enthalten, wird aber keinem Mitglied mehr persönlich zugerechnet.
      if (thrower.memberId === null) {
        continue;
      }
      byThrower.set(
        thrower.memberId,
        (byThrower.get(thrower.memberId) ?? 0) + 1
      );
    }
  }

  return {
    totalHighlights: events.length,
    singleHighlights,
    doubleShortlegs,
    byCategory,
    byRule: [...byRule.entries()]
      .map(([ruleId, count]) => ({ ruleId, count }))
      .sort((a, b) => a.ruleId - b.ruleId),
    byThrower: [...byThrower.entries()]
      .map(([memberId, count]) => ({ memberId, count }))
      .sort((a, b) => a.memberId - b.memberId),
    byGameDay: [...byGameDay.entries()]
      .map(([gameDayId, count]) => ({ gameDayId, count }))
      .sort((a, b) => a.gameDayId - b.gameDayId),
    unassignedEventIds: unassignedEventIds.sort((a, b) => a - b),
    unassignedCount: unassignedEventIds.length
  };
}

export interface MemberHighlightStatistics {
  memberId: number;
  total: number;
  singleHighlights: number;
  doubleShortlegs: number;
  byCategory: Record<Category, number>;
  byRule: RuleCount[];
  unassignedCount: number;
}

export interface MemberStatisticsResult {
  members: MemberHighlightStatistics[];
  unassignedCount: number;
}

/**
 * Persönliche Highlight-Anzahlen je Mitglied.
 *
 * Ein Doppel-Shortleg zählt für beide beteiligten Werfer jeweils einmal.
 * Highlights ohne gültige Preisregel sind in `total` und `byCategory`
 * enthalten, aber nicht in `byRule`.
 */
export function calculateMemberStatistics(
  season: Season,
  filter: HighlightStatisticsFilter = {}
): MemberStatisticsResult {
  const events = filterHighlights(season, filter);
  const memberIds =
    filter.memberId !== undefined
      ? [filter.memberId]
      : season.members.map((member) => member.id);
  const rows = new Map<number, MemberHighlightStatistics>();

  for (const memberId of memberIds) {
    rows.set(memberId, {
      memberId,
      total: 0,
      singleHighlights: 0,
      doubleShortlegs: 0,
      byCategory: emptyCategoryCounts(),
      byRule: [],
      unassignedCount: 0
    });
  }

  for (const event of events) {
    for (const thrower of event.throwers) {
      if (thrower.memberId === null) {
        continue;
      }
      const row = rows.get(thrower.memberId);
      if (!row) {
        continue;
      }

      row.total += 1;
      row.byCategory[event.category] += 1;
      if (event.eventType === "single") {
        row.singleHighlights += 1;
      } else {
        row.doubleShortlegs += 1;
      }

      const ruleId = effectiveRuleId(event);
      if (ruleId === null) {
        row.unassignedCount += 1;
      } else {
        const existing = row.byRule.find((entry) => entry.ruleId === ruleId);
        if (existing) {
          existing.count += 1;
        } else {
          row.byRule.push({ ruleId, count: 1 });
        }
      }
    }
  }

  return {
    members: [...rows.values()]
      .map((row) => ({
        ...row,
        byRule: [...row.byRule].sort((a, b) => a.ruleId - b.ruleId)
      }))
      .sort((a, b) => a.memberId - b.memberId),
    unassignedCount: events.filter((event) => effectiveRuleId(event) === null)
      .length
  };
}

export interface RuleStatisticsRow {
  ruleId: number;
  category: Category;
  rangeMin: number;
  rangeMax: number;
  pricePerPayerCents: number;
  active: boolean;
  count: number;
}

export interface RuleStatisticsResult {
  rules: RuleStatisticsRow[];
  unassignedCount: number;
}

const CATEGORY_ORDER: Record<Category, number> = {
  highscore: 0,
  highfinish: 1,
  shortleg: 2
};

/**
 * Anzahl der Highlights je Preisregel. Regeln ohne Treffer bleiben mit
 * `count = 0` enthalten, damit die Statistik vollständig bleibt.
 * Beibehaltene Highlights mit gelöschter Regel erhalten eine Zeile aus ihrer
 * Momentaufnahme. Nicht zuordenbare Highlights werden separat gezählt.
 */
export function calculateRuleStatistics(
  season: Season,
  filter: HighlightStatisticsFilter = {}
): RuleStatisticsResult {
  const events = filterHighlights(season, filter);
  const counts = new Map<number, number>();
  const retainedRules = new Map<
    number,
    {
      category: Category;
      rangeMin: number;
      rangeMax: number;
      pricePerPayerCents: number;
    }
  >();
  let unassignedCount = 0;

  for (const event of events) {
    const ruleId = effectiveRuleId(event);
    if (ruleId === null) {
      unassignedCount += 1;
      continue;
    }

    counts.set(ruleId, (counts.get(ruleId) ?? 0) + 1);

    // Eine beibehaltene Zuordnung kann auf eine gelöschte Regel verweisen.
    // Damit die Statistik vollständig bleibt, wird für sie eine Zeile aus der
    // Momentaufnahme des Highlights erzeugt.
    if (
      hasRetainedPrice(event) &&
      event.retainedRuleId === ruleId &&
      !season.priceRules.some((rule) => rule.id === ruleId) &&
      !retainedRules.has(ruleId)
    ) {
      retainedRules.set(ruleId, {
        category: event.retainedCategory ?? event.category,
        rangeMin: event.retainedRangeMin ?? 0,
        rangeMax: event.retainedRangeMax ?? event.retainedRangeMin ?? 0,
        pricePerPayerCents: event.retainedPricePerPayerCents ?? 0
      });
    }
  }

  const rows: RuleStatisticsRow[] = [
    ...season.priceRules.map((rule) => ({
      ruleId: rule.id,
      category: rule.category,
      rangeMin: rule.rangeMin,
      rangeMax: rule.rangeMax,
      pricePerPayerCents: rule.pricePerPayerCents,
      active: rule.active,
      count: counts.get(rule.id) ?? 0
    })),
    ...[...retainedRules.entries()].map(([ruleId, retained]) => ({
      ruleId,
      category: retained.category,
      rangeMin: retained.rangeMin,
      rangeMax: retained.rangeMax,
      pricePerPayerCents: retained.pricePerPayerCents,
      active: false,
      count: counts.get(ruleId) ?? 0
    }))
  ];

  return {
    rules: rows.sort(
      (a, b) =>
        CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] ||
        a.rangeMin - b.rangeMin ||
        a.rangeMax - b.rangeMax ||
        a.ruleId - b.ruleId
    ),
    unassignedCount
  };
}
