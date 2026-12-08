import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addPriceRule,
  addSingleHighlight,
  calculateHighlightStatistics,
  calculateRuleStatistics,
  calculateSeasonBilling,
  effectiveRuleId,
  hasRetainedPrice,
  recalculateHighlights,
  retainHighlightPrice,
  updateHighlightValue,
  type HighlightEvent,
  type Season
} from "../index";
import {
  amountFor,
  lastHighlight,
  makeSeason,
  memberIdByName
} from "./fixtures";

const RETAINED_AT = "2026-02-01T12:00:00.000Z";

function replaceHighlight(
  season: Season,
  highlight: HighlightEvent
): Season {
  return {
    ...season,
    highlights: season.highlights.map((candidate) =>
      candidate.id === highlight.id ? highlight : candidate
    )
  };
}

function withRulePrice(season: Season, ruleId: number, price: number): Season {
  return {
    ...season,
    priceRules: season.priceRules.map((rule) =>
      rule.id === ruleId ? { ...rule, pricePerPayerCents: price } : rule
    )
  };
}

function withoutRule(season: Season, ruleId: number): Season {
  return {
    ...season,
    priceRules: season.priceRules.filter((rule) => rule.id !== ruleId)
  };
}

function makeRetainedSingleHighlightSeason() {
  let season = makeSeason();
  season = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 15,
    rangeMax: 17,
    pricePerPayerCents: 50
  });
  season = addSingleHighlight(season, {
    gameDayId: season.gameDays[0].id,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: memberIdByName(season, "Hannes")
  });

  const retained = retainHighlightPrice(
    lastHighlight(season),
    season.priceRules,
    RETAINED_AT
  );
  return replaceHighlight(season, retained);
}

describe("Preis-Beibehaltung im Domain-Kern", () => {
  it("behält Preiszuordnung und Preis trotz geänderter Regel bei", () => {
    const season = makeRetainedSingleHighlightSeason();
    const retained = lastHighlight(season);

    expect(hasRetainedPrice(retained)).toBe(true);
    expect(retained.retainedPricePerPayerCents).toBe(50);
    expect(retained.retainedRuleId).toBe(1);
    expect(retained.retainedRangeMin).toBe(15);
    expect(retained.retainedRangeMax).toBe(17);
    expect(retained.retainedCategory).toBe("shortleg");
    expect(retained.retainedAt).toBe(RETAINED_AT);
    expect(effectiveRuleId(retained)).toBe(1);

    const changed = withRulePrice(season, 1, 80);
    const billing = calculateSeasonBilling(changed);
    const event = billing.gameDays[0].eventBillings[0];

    expect(event.valid).toBe(true);
    expect(event.retained).toBe(true);
    expect(event.ruleId).toBe(1);
    expect(event.pricePerPayerCents).toBe(50);
    expect(billing.totalCents).toBe(300);
    expect(billing.incomplete).toBe(false);
  });

  it("bleibt gültig, wenn die ursprüngliche Regel gelöscht wurde", () => {
    const season = withoutRule(makeRetainedSingleHighlightSeason(), 1);
    const retained = {
      ...lastHighlight(season),
      ruleId: null
    };
    const deletedRuleSeason = replaceHighlight(season, retained);

    const billing = calculateSeasonBilling(deletedRuleSeason);
    const event = billing.gameDays[0].eventBillings[0];

    expect(event.valid).toBe(true);
    expect(event.retained).toBe(true);
    expect(event.ruleId).toBe(1);
    expect(event.pricePerPayerCents).toBe(50);
    expect(billing.totalCents).toBe(300);
    expect(billing.incomplete).toBe(false);
    expect(billing.byRule).toEqual([{ ruleId: 1, cents: 300 }]);
  });

  it("zählt beibehaltene Highlights in allen Statistiken als zugeordnet", () => {
    const season = withoutRule(makeRetainedSingleHighlightSeason(), 1);
    const deletedRuleSeason = replaceHighlight(season, {
      ...lastHighlight(season),
      ruleId: null
    });

    const statistics = calculateHighlightStatistics(deletedRuleSeason);
    expect(statistics.totalHighlights).toBe(1);
    expect(statistics.unassignedCount).toBe(0);
    expect(statistics.unassignedEventIds).toEqual([]);
    expect(statistics.byRule).toEqual([{ ruleId: 1, count: 1 }]);

    const ruleStatistics = calculateRuleStatistics(deletedRuleSeason);
    expect(ruleStatistics.unassignedCount).toBe(0);
    expect(ruleStatistics.rules).toEqual([
      {
        ruleId: 1,
        category: "shortleg",
        rangeMin: 15,
        rangeMax: 17,
        pricePerPayerCents: 50,
        active: false,
        count: 1
      }
    ]);
  });

  it("behält einen bereits beibehaltenen Preis bei einer weiteren Änderung", () => {
    const season = makeRetainedSingleHighlightSeason();
    const changed = withRulePrice(season, 1, 80);

    const again = retainHighlightPrice(
      lastHighlight(changed),
      changed.priceRules,
      "2026-03-01T12:00:00.000Z"
    );

    expect(again.retainedPricePerPayerCents).toBe(50);
    expect(again.retainedRuleId).toBe(1);
    expect(again.retainedAt).toBe("2026-03-01T12:00:00.000Z");
  });

  it("berücksichtigt einen beibehaltenen Preis von 0 als gültig", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 0
    });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Hannes")
    });
    season = replaceHighlight(
      season,
      retainHighlightPrice(lastHighlight(season), season.priceRules, RETAINED_AT)
    );

    const billing = calculateSeasonBilling(season);
    expect(billing.gameDays[0].eventBillings[0].retained).toBe(true);
    expect(billing.gameDays[0].eventBillings[0].pricePerPayerCents).toBe(0);
    expect(billing.incomplete).toBe(false);
  });

  it("berechnet ein beibehaltenes Doppel-Shortleg weiterhin vollständig ab", () => {
    let season = makeSeason({ defaultDoubleBillingMode: "half_each" });
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 18,
      rangeMax: 20,
      pricePerPayerCents: 100
    });
    season = addDoubleShortleg(season, {
      gameDayId: season.gameDays[0].id,
      numericValue: 20,
      throwerMemberIds: [
        memberIdByName(season, "Hannes"),
        memberIdByName(season, "Maurice")
      ]
    });
    season = replaceHighlight(
      season,
      retainHighlightPrice(lastHighlight(season), season.priceRules, RETAINED_AT)
    );

    const changed = withRulePrice(season, 1, 999);
    const billing = calculateSeasonBilling(changed);

    expect(billing.totalCents).toBe(600);
    expect(
      amountFor(billing.memberTotals, memberIdByName(season, "Hannes"))
    ).toBe(50);
    expect(
      amountFor(billing.memberTotals, memberIdByName(season, "Maurice"))
    ).toBe(50);
    expect(billing.gameDays[0].eventBillings[0].retained).toBe(true);
  });

  it("beendet die Beibehaltung bei einer vollständigen Neuberechnung", () => {
    const retainedSeason = makeRetainedSingleHighlightSeason();
    const changed = withRulePrice(retainedSeason, 1, 80);

    const recalculated = recalculateHighlights(
      changed.highlights,
      changed.priceRules
    );
    const recalculatedSeason = {
      ...changed,
      highlights: recalculated
    };
    const highlight = recalculated[0];

    expect(hasRetainedPrice(highlight)).toBe(false);
    expect(highlight.retainedPricePerPayerCents).toBeNull();
    expect(highlight.retainedRuleId).toBeNull();
    expect(highlight.retainedAt).toBeNull();
    expect(highlight.ruleId).toBe(1);
    expect(calculateSeasonBilling(recalculatedSeason).totalCents).toBe(480);
  });

  it("ordnet nach vollständiger Neuberechnung ohne passende Regel neu zu", () => {
    const season = withoutRule(makeRetainedSingleHighlightSeason(), 1);
    const deletedRuleSeason = replaceHighlight(season, {
      ...lastHighlight(season),
      ruleId: null
    });

    const recalculated = recalculateHighlights(
      deletedRuleSeason.highlights,
      deletedRuleSeason.priceRules
    );

    expect(recalculated[0].ruleId).toBeNull();
    expect(hasRetainedPrice(recalculated[0])).toBe(false);
    expect(
      calculateSeasonBilling({
        ...deletedRuleSeason,
        highlights: recalculated
      }).incomplete
    ).toBe(true);
  });

  it("beendet die Beibehaltung bei einer Wertänderung und wertet neu aus", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    season = addPriceRule(season, {
      id: 2,
      category: "shortleg",
      rangeMin: 18,
      rangeMax: 20,
      pricePerPayerCents: 20
    });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Hannes")
    });
    season = replaceHighlight(
      season,
      retainHighlightPrice(lastHighlight(season), season.priceRules, RETAINED_AT)
    );
    const changed = withRulePrice(season, 1, 80);

    const updated = updateHighlightValue(
      changed,
      lastHighlight(changed).id,
      20
    );
    const highlight = lastHighlight(updated);

    expect(hasRetainedPrice(highlight)).toBe(false);
    expect(highlight.retainedPricePerPayerCents).toBeNull();
    expect(highlight.ruleId).toBe(2);
    expect(calculateSeasonBilling(updated).totalCents).toBe(6 * 20);
  });
});
