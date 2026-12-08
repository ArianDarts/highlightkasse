import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addPriceRule,
  addSingleHighlight,
  applyPriceRuleActivation,
  applyPriceRuleUpdate,
  applyRuleDeletion,
  calculateRuleStatistics,
  calculateSeasonBilling,
  deletePriceRule,
  effectiveRuleId,
  hasRetainedPrice,
  previewPriceRuleActivation,
  previewPriceRuleDeletion,
  previewPriceRuleUpdate,
  recalculateHighlights,
  retainHighlightPrice,
  setPriceRuleActive,
  updatePriceRule,
  type HighlightEvent,
  type Season
} from "../index";
import {
  lastHighlight,
  makeSeason,
  memberIdByName
} from "./fixtures";

const RETAINED_AT = "2026-02-01T12:00:00.000Z";

function retain(season: Season, highlightId: number): Season {
  return {
    ...season,
    highlights: season.highlights.map((highlight) =>
      highlight.id === highlightId
        ? retainHighlightPrice(highlight, season.priceRules, RETAINED_AT)
        : highlight
    )
  };
}

function makeTwoRuleSeason() {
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
  season = addSingleHighlight(season, {
    gameDayId: season.gameDays[0].id,
    category: "shortleg",
    numericValue: 20,
    throwerMemberId: memberIdByName(season, "Maurice")
  });
  return season;
}

function eventBilling(season: Season, eventId: number) {
  for (const day of calculateSeasonBilling(season).gameDays) {
    const billing = day.eventBillings.find(
      (candidate) => candidate.eventId === eventId
    );
    if (billing) {
      return billing;
    }
  }
  throw new Error(`Kein Abrechnungseintrag für Highlight ${eventId}.`);
}

function highlightById(season: Season, eventId: number): HighlightEvent {
  const highlight = season.highlights.find(
    (candidate) => candidate.id === eventId
  );
  if (!highlight) {
    throw new Error(`Highlight ${eventId} wurde nicht gefunden.`);
  }
  return highlight;
}

describe("Regeländerungen mit Strategie", () => {
  it("rechnet bei recalculate alle Highlights neu, auch zuvor beibehaltene", () => {
    let season = retain(makeTwoRuleSeason(), 1);
    expect(hasRetainedPrice(highlightById(season, 1))).toBe(true);

    const result = applyPriceRuleUpdate(
      season.priceRules,
      season.highlights,
      1,
      { pricePerPayerCents: 80 },
      "recalculate"
    );

    expect(result.affectedHighlightIds).toEqual([1]);
    expect(result.strategy).toBe("recalculate");

    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(hasRetainedPrice(highlightById(season, 1))).toBe(false);
    expect(highlightById(season, 1).ruleId).toBe(1);
    expect(eventBilling(season, 1).pricePerPayerCents).toBe(80);
    expect(eventBilling(season, 1).retained).toBe(false);
    expect(eventBilling(season, 2).pricePerPayerCents).toBe(20);
  });

  it("hält bei retain den bisherigen Preis betroffener, nicht beibehaltener Highlights fest", () => {
    let season = makeTwoRuleSeason();

    const result = applyPriceRuleUpdate(
      season.priceRules,
      season.highlights,
      1,
      { pricePerPayerCents: 80 },
      "retain"
    );

    expect(result.affectedHighlightIds).toEqual([1]);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };

    const retained = highlightById(season, 1);
    expect(hasRetainedPrice(retained)).toBe(true);
    expect(retained.retainedPricePerPayerCents).toBe(50);
    expect(retained.retainedRuleId).toBe(1);
    expect(effectiveRuleId(retained)).toBe(1);

    const billing = eventBilling(season, 1);
    expect(billing.retained).toBe(true);
    expect(billing.ruleId).toBe(1);
    expect(billing.pricePerPayerCents).toBe(50);

    // Nicht betroffenes Highlight bleibt unverändert.
    expect(hasRetainedPrice(highlightById(season, 2))).toBe(false);
    expect(eventBilling(season, 2).pricePerPayerCents).toBe(20);
  });

  it("überschreibt einen bereits beibehaltenen Preis bei weiteren retain-Änderungen nicht", () => {
    let season = makeTwoRuleSeason();
    season = updatePriceRule(season, 1, { pricePerPayerCents: 80 }, "retain");
    const firstRetention = highlightById(season, 1);
    expect(firstRetention.retainedPricePerPayerCents).toBe(50);

    season = updatePriceRule(season, 1, { pricePerPayerCents: 90 }, "retain");

    const retained = highlightById(season, 1);
    expect(retained.retainedPricePerPayerCents).toBe(50);
    expect(retained.retainedAt).toBe(firstRetention.retainedAt);
    expect(eventBilling(season, 1).pricePerPayerCents).toBe(50);
  });

  it("hält bei einer Bereichsverkleinerung mit retain den bisherigen Preis", () => {
    let season = makeTwoRuleSeason();

    const result = applyPriceRuleUpdate(
      season.priceRules,
      season.highlights,
      1,
      { rangeMax: 16 },
      "retain"
    );
    expect(result.affectedHighlightIds).toEqual([1]);

    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    const retained = highlightById(season, 1);
    expect(hasRetainedPrice(retained)).toBe(true);
    expect(retained.retainedPricePerPayerCents).toBe(50);
    expect(retained.retainedRangeMin).toBe(15);
    expect(retained.retainedRangeMax).toBe(17);
    expect(eventBilling(season, 1).pricePerPayerCents).toBe(50);
    expect(calculateSeasonBilling(season).incomplete).toBe(false);
  });

  it("macht bei einer Bereichsverkleinerung mit recalculate betroffene Highlights unzugeordnet", () => {
    let season = makeTwoRuleSeason();
    season = updatePriceRule(season, 1, { rangeMax: 16 }, "recalculate");

    expect(highlightById(season, 1).ruleId).toBeNull();
    expect(eventBilling(season, 1).valid).toBe(false);
    expect(calculateSeasonBilling(season).incomplete).toBe(true);
    expect(eventBilling(season, 2).pricePerPayerCents).toBe(20);
  });

  it("ordnet bei einer Bereichserweiterung mit retain bisher unzugeordnete Highlights neu zu", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 16,
      pricePerPayerCents: 50
    });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Hannes")
    });
    expect(lastHighlight(season).ruleId).toBeNull();

    const result = applyPriceRuleUpdate(
      season.priceRules,
      season.highlights,
      1,
      { rangeMax: 17 },
      "retain"
    );

    expect(result.affectedHighlightIds).toEqual([lastHighlight(season).id]);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(lastHighlight(season).ruleId).toBe(1);
    expect(hasRetainedPrice(lastHighlight(season))).toBe(false);
    expect(eventBilling(season, lastHighlight(season).id).pricePerPayerCents).toBe(
      50
    );
  });

  it("behandelt eine Kategorieänderung mit retain als Preis-Beibehaltung", () => {
    let season = makeTwoRuleSeason();

    const result = applyPriceRuleUpdate(
      season.priceRules,
      season.highlights,
      1,
      { category: "highscore" },
      "retain"
    );
    expect(result.affectedHighlightIds).toEqual([1]);

    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    const retained = highlightById(season, 1);
    expect(hasRetainedPrice(retained)).toBe(true);
    expect(retained.retainedPricePerPayerCents).toBe(50);
    expect(retained.retainedCategory).toBe("shortleg");
    expect(eventBilling(season, 1).pricePerPayerCents).toBe(50);
    expect(eventBilling(season, 1).retained).toBe(true);
  });

  it("behandelt auch die untere Bereichsgrenze als betroffen", () => {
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
      numericValue: 15,
      throwerMemberId: memberIdByName(season, "Hannes")
    });

    const result = applyPriceRuleUpdate(
      season.priceRules,
      season.highlights,
      1,
      { rangeMin: 16 },
      "retain"
    );

    expect(result.affectedHighlightIds).toEqual([lastHighlight(season).id]);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(hasRetainedPrice(lastHighlight(season))).toBe(true);
    expect(lastHighlight(season).retainedPricePerPayerCents).toBe(50);
    expect(eventBilling(season, lastHighlight(season).id).pricePerPayerCents).toBe(
      50
    );

    let recalculateSeason = makeSeason();
    recalculateSeason = addPriceRule(recalculateSeason, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    recalculateSeason = addSingleHighlight(recalculateSeason, {
      gameDayId: recalculateSeason.gameDays[0].id,
      category: "shortleg",
      numericValue: 15,
      throwerMemberId: memberIdByName(recalculateSeason, "Hannes")
    });

    const recalculated = applyPriceRuleUpdate(
      recalculateSeason.priceRules,
      recalculateSeason.highlights,
      1,
      { rangeMin: 16 },
      "recalculate"
    );
    expect(recalculated.highlights[0].ruleId).toBeNull();
  });

  it("meldet bei einer Änderung ohne tatsächliche Auswirkung keine betroffenen Highlights", () => {
    let season = makeTwoRuleSeason();
    season = retain(season, 2);
    const retainedBefore = highlightById(season, 2);

    const result = applyPriceRuleUpdate(
      season.priceRules,
      season.highlights,
      1,
      { rangeMin: 14 },
      "recalculate"
    );

    expect(result.affectedHighlightIds).toEqual([]);

    const unchanged = { ...season, highlights: result.highlights };
    expect(highlightById(unchanged, 2)).toEqual(retainedBefore);
    expect(hasRetainedPrice(highlightById(unchanged, 2))).toBe(true);
  });

  it("verlangt bei einer Deaktivierung ohne Auswirkung keine Beibehaltungsentscheidung", () => {
    let season = makeTwoRuleSeason();

    const result = applyPriceRuleActivation(
      season.priceRules,
      season.highlights,
      1,
      false
    );

    expect(result.affectedHighlightIds).toEqual([]);
    expect(result.rules.find((rule) => rule.id === 1)?.active).toBe(false);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(highlightById(season, 1).ruleId).toBe(1);
    expect(hasRetainedPrice(highlightById(season, 1))).toBe(false);
    expect(eventBilling(season, 1).pricePerPayerCents).toBe(50);
  });

  it("ordnet bei einer Aktivierung mit retain bisher unzugeordnete Highlights zu", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50,
      active: false
    });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Hannes")
    });
    expect(lastHighlight(season).ruleId).toBeNull();

    const result = applyPriceRuleActivation(
      season.priceRules,
      season.highlights,
      1,
      true,
      "retain"
    );

    expect(result.affectedHighlightIds).toEqual([lastHighlight(season).id]);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(lastHighlight(season).ruleId).toBe(1);
    expect(hasRetainedPrice(lastHighlight(season))).toBe(false);
    expect(eventBilling(season, lastHighlight(season).id).pricePerPayerCents).toBe(
      50
    );
  });

  it("behält beim Löschen mit delete-highlights nicht betroffene beibehaltene Highlights", () => {
    let season = retain(makeTwoRuleSeason(), 2);
    const retainedBefore = highlightById(season, 2);

    const result = applyRuleDeletion(
      season.priceRules,
      season.highlights,
      1,
      "delete-highlights"
    );

    expect(result.affectedHighlightIds).toEqual([1]);
    expect(result.deletedHighlightIds).toEqual([1]);
    expect(result.highlights).toHaveLength(1);
    expect(highlightById({ ...season, highlights: result.highlights }, 2)).toEqual(
      retainedBefore
    );
  });

  it("rechnet beim Löschen mit keep-highlights nur betroffene Highlights neu", () => {
    let season = retain(makeTwoRuleSeason(), 2);
    const retainedBefore = highlightById(season, 2);

    const result = applyRuleDeletion(
      season.priceRules,
      season.highlights,
      1,
      "keep-highlights"
    );

    expect(result.affectedHighlightIds).toEqual([1]);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(highlightById(season, 1).ruleId).toBeNull();
    expect(hasRetainedPrice(highlightById(season, 1))).toBe(false);
    expect(highlightById(season, 2)).toEqual(retainedBefore);
    expect(eventBilling(season, 2).pricePerPayerCents).toBe(20);
  });

  it("beendet beim Löschen mit keep-highlights auch eine Beibehaltung betroffener Highlights", () => {
    let season = retain(makeTwoRuleSeason(), 1);

    const result = applyRuleDeletion(
      season.priceRules,
      season.highlights,
      1,
      "keep-highlights"
    );

    expect(result.affectedHighlightIds).toEqual([1]);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(hasRetainedPrice(highlightById(season, 1))).toBe(false);
    expect(highlightById(season, 1).ruleId).toBeNull();
    expect(calculateSeasonBilling(season).incomplete).toBe(true);
  });

  it("behält beim Löschen mit keep-prices die bisherigen Preise der betroffenen Highlights", () => {
    let season = makeTwoRuleSeason();

    const result = applyRuleDeletion(
      season.priceRules,
      season.highlights,
      1,
      "keep-prices"
    );

    expect(result.affectedHighlightIds).toEqual([1]);
    expect(result.deletedHighlightIds).toEqual([]);
    season = { ...season, priceRules: result.rules, highlights: result.highlights };

    const retained = highlightById(season, 1);
    expect(hasRetainedPrice(retained)).toBe(true);
    expect(retained.ruleId).toBeNull();
    expect(retained.retainedRuleId).toBe(1);
    expect(retained.retainedPricePerPayerCents).toBe(50);

    const billing = eventBilling(season, 1);
    expect(billing.valid).toBe(true);
    expect(billing.retained).toBe(true);
    expect(billing.ruleId).toBe(1);
    expect(billing.pricePerPayerCents).toBe(50);
    expect(calculateSeasonBilling(season).incomplete).toBe(false);
  });

  it("überschreibt beim Löschen mit keep-prices keine bereits beibehaltenen Preise", () => {
    let season = retain(makeTwoRuleSeason(), 1);
    const retainedBefore = highlightById(season, 1);

    const result = applyRuleDeletion(
      season.priceRules,
      season.highlights,
      1,
      "keep-prices"
    );

    season = { ...season, priceRules: result.rules, highlights: result.highlights };
    expect(highlightById(season, 1)).toEqual({
      ...retainedBefore,
      ruleId: null
    });
    expect(highlightById(season, 1).retainedPricePerPayerCents).toBe(50);
  });

  it("berücksichtigt gelöschte Regeln in der Regelstatistik weiterhin über beibehaltene Preise", () => {
    let season = makeTwoRuleSeason();
    season = deletePriceRule(season, 1, "keep-prices");

    const statistics = calculateRuleStatistics(season);
    expect(statistics.unassignedCount).toBe(0);
    expect(
      statistics.rules.find((rule) => rule.ruleId === 1)
    ).toMatchObject({
      ruleId: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50,
      active: false,
      count: 1
    });
  });

  it("beendet beim Hinzufügen einer Regel keine bestehende Preis-Beibehaltung", () => {
    let season = retain(makeTwoRuleSeason(), 1);
    const retainedBefore = highlightById(season, 1);

    season = addPriceRule(season, {
      id: 3,
      category: "highscore",
      rangeMin: 100,
      rangeMax: 129,
      pricePerPayerCents: 60
    });

    expect(highlightById(season, 1)).toEqual(retainedBefore);
    expect(eventBilling(season, 1).pricePerPayerCents).toBe(50);
  });

  it("ordnet beim Hinzufügen einer Regel bisher unzugeordnete Highlights zu, ohne Beibehaltungen zu beenden", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 18,
      rangeMax: 20,
      pricePerPayerCents: 20
    });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 20,
      throwerMemberId: memberIdByName(season, "Maurice")
    });
    season = retain(season, lastHighlight(season).id);
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Hannes")
    });
    expect(season.highlights[1].ruleId).toBeNull();

    season = addPriceRule(season, {
      id: 2,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });

    expect(season.highlights[1].ruleId).toBe(2);
    expect(hasRetainedPrice(season.highlights[0])).toBe(true);
    expect(season.highlights[0].retainedPricePerPayerCents).toBe(20);
  });
});

describe("Vorschauen für Regeländerungen mit Strategie", () => {
  it("zeigt bei einer Preisänderung mit retain die betroffenen Highlights ohne Preisänderung", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleUpdate(
      season,
      1,
      { pricePerPayerCents: 80 },
      "retain"
    );
    const applied = updatePriceRule(
      season,
      1,
      { pricePerPayerCents: 80 },
      "retain"
    );

    expect(preview.affectedHighlightIds).toEqual([1]);
    expect(preview.after.totalCents).toBe(preview.before.totalCents);
    expect(preview.totalDeltaCents).toBe(0);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
  });

  it("zeigt bei einer Preisänderung mit recalculate die tatsächliche Preiserhöhung", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleUpdate(
      season,
      1,
      { pricePerPayerCents: 80 },
      "recalculate"
    );
    const applied = updatePriceRule(
      season,
      1,
      { pricePerPayerCents: 80 },
      "recalculate"
    );

    expect(preview.affectedHighlightIds).toEqual([1]);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
    expect(preview.totalDeltaCents).toBeGreaterThan(0);
  });

  it("zeigt bei einer Bereichsverkleinerung mit retain keine Summenänderung", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleUpdate(
      season,
      1,
      { rangeMax: 16 },
      "retain"
    );
    const applied = updatePriceRule(season, 1, { rangeMax: 16 }, "retain");

    expect(preview.affectedHighlightIds).toEqual([1]);
    expect(preview.after.totalCents).toBe(preview.before.totalCents);
    expect(preview.after.incomplete).toBe(false);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
  });

  it("zeigt bei einer Bereichsverkleinerung mit recalculate die Unvollständigkeit", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleUpdate(
      season,
      1,
      { rangeMax: 16 },
      "recalculate"
    );
    const applied = updatePriceRule(season, 1, { rangeMax: 16 }, "recalculate");

    expect(preview.affectedHighlightIds).toEqual([1]);
    expect(preview.after.incomplete).toBe(true);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
  });

  it("zeigt bei einer Aktivierung mit retain die Zuordnung bisher unzugeordneter Highlights", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50,
      active: false
    });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Hannes")
    });

    const preview = previewPriceRuleActivation(season, 1, true, "retain");
    const applied = setPriceRuleActive(season, 1, true, "retain");

    expect(preview.affectedHighlightIds).toEqual([lastHighlight(season).id]);
    expect(preview.after.incomplete).toBe(false);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
  });

  it("zeigt bei einer Deaktivierung ohne Auswirkung keine betroffenen Highlights", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleActivation(season, 1, false);

    expect(preview.affectedHighlightIds).toEqual([]);
    expect(preview.after.totalCents).toBe(preview.before.totalCents);
  });

  it("zeigt die Auswirkung des Löschens mit keep-prices als unveränderte Summe", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleDeletion(season, 1, "keep-prices");
    const applied = deletePriceRule(season, 1, "keep-prices");

    expect(preview.affectedHighlightIds).toEqual([1]);
    expect(preview.after.totalCents).toBe(preview.before.totalCents);
    expect(preview.after.incomplete).toBe(false);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
  });

  it("zeigt die Auswirkung des Löschens mit keep-highlights", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleDeletion(season, 1, "keep-highlights");
    const applied = deletePriceRule(season, 1, "keep-highlights");

    expect(preview.affectedHighlightIds).toEqual([1]);
    expect(preview.after.incomplete).toBe(true);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
  });

  it("zeigt die Auswirkung des Löschens mit delete-highlights", () => {
    const season = makeTwoRuleSeason();
    const preview = previewPriceRuleDeletion(season, 1, "delete-highlights");
    const applied = deletePriceRule(season, 1, "delete-highlights");

    expect(preview.affectedHighlightIds).toEqual([1]);
    expect(preview.after.incomplete).toBe(false);
    expect(preview.after.totalCents).toBe(
      calculateSeasonBilling(applied).totalCents
    );
  });

  it("stimmt mit einer vollständigen Neuberechnung überein", () => {
    let season = retain(makeTwoRuleSeason(), 1);
    season = addGameDay(season, { name: "Spieltag 2" });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[1].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Nico")
    });

    const updatedRules = season.priceRules.map((rule) =>
      rule.id === 1 ? { ...rule, pricePerPayerCents: 70 } : rule
    );
    const expected = calculateSeasonBilling({
      ...season,
      priceRules: updatedRules,
      highlights: recalculateHighlights(season.highlights, updatedRules)
    });
    const applied = updatePriceRule(
      season,
      1,
      { pricePerPayerCents: 70 },
      "recalculate"
    );

    expect(calculateSeasonBilling(applied).totalCents).toBe(
      expected.totalCents
    );
  });
});
