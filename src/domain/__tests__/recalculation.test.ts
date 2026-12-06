import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addPriceRule,
  addSingleHighlight,
  applyRuleDeletion,
  calculateSeasonBilling,
  deletePriceRule,
  setPriceRuleActive,
  updatePriceRule
} from "../index";
import {
  lastHighlight,
  makeSeason,
  memberIdByName
} from "./fixtures";

describe("Automatische Neuberechnung (§6)", () => {
  it("berechnet bei Preisänderung alle Highlights über alle Spieltage neu", () => {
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
    season = addGameDay(season, { name: "Spieltag 2" });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[1].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Maurice")
    });

    expect(calculateSeasonBilling(season).totalCents).toBe(600);

    season = updatePriceRule(season, 1, { pricePerPayerCents: 80 });

    expect(season.highlights.map((highlight) => highlight.ruleId)).toEqual([
      1, 1
    ]);
    expect(calculateSeasonBilling(season).totalCents).toBe(960);
  });

  it("wertet bei Bereichsänderung neu aus und markiert ohne Treffer als unzugeordnet", () => {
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

    expect(lastHighlight(season).ruleId).toBe(1);

    season = updatePriceRule(season, 1, { rangeMax: 16 });
    expect(lastHighlight(season).ruleId).toBeNull();
    expect(calculateSeasonBilling(season).incomplete).toBe(true);

    season = addPriceRule(season, {
      id: 3,
      category: "shortleg",
      rangeMin: 17,
      rangeMax: 17,
      pricePerPayerCents: 30
    });
    expect(lastHighlight(season).ruleId).toBe(3);
    expect(calculateSeasonBilling(season).totalCents).toBe(6 * 30);
  });

  it("behält bei Deaktivierung die Zuordnung bestehender Highlights", () => {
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

    season = setPriceRuleActive(season, 1, false);
    expect(lastHighlight(season).ruleId).toBe(1);
    expect(calculateSeasonBilling(season).totalCents).toBe(300);

    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Maurice")
    });
    expect(season.highlights[1].ruleId).toBeNull();
  });

  it("ordnet bei Reaktivierung unzugeordnete Highlights wieder zu", () => {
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

    season = setPriceRuleActive(season, 1, true);
    expect(lastHighlight(season).ruleId).toBe(1);
    expect(calculateSeasonBilling(season).totalCents).toBe(300);
  });

  it("behält beim Löschen mit „Highlights behalten“ die Highlights und wertet neu aus", () => {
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

    season = deletePriceRule(season, 1, "keep-highlights");

    expect(season.highlights).toHaveLength(2);
    expect(season.highlights[0].ruleId).toBeNull();
    expect(season.highlights[1].ruleId).toBe(2);
    expect(calculateSeasonBilling(season).incomplete).toBe(true);
  });

  it("löscht beim Löschen mit „Highlights ebenfalls löschen“ alle betroffenen Highlights", () => {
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

    season = deletePriceRule(season, 1, "delete-highlights");

    expect(season.highlights).toHaveLength(1);
    expect(season.highlights[0].numericValue).toBe(20);
    expect(season.highlights[0].ruleId).toBe(2);
  });

  it("zählt auch unzugeordnete Highlights als betroffen, wenn ihr Wert im Bereich liegt", () => {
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

    const result = applyRuleDeletion(
      season.priceRules,
      season.highlights,
      1,
      "keep-highlights"
    );
    expect(result.affectedHighlightIds).toEqual([lastHighlight(season).id]);

    season = deletePriceRule(season, 1, "delete-highlights");
    expect(season.highlights).toHaveLength(0);
  });

  it("speichert keinen festgeschriebenen Preis am Highlight", () => {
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

    expect("pricePerPayerCents" in lastHighlight(season)).toBe(false);
    expect("priceCents" in lastHighlight(season)).toBe(false);
    expect("priceSnapshot" in lastHighlight(season)).toBe(false);
  });
});
