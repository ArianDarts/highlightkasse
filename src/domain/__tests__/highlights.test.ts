import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addPriceRule,
  addSingleHighlight,
  calculateHighlightStatistics,
  calculateSeasonBilling,
  deleteHighlight,
  setPriceRuleActive,
  updateHighlightValue,
  updateSingleHighlightThrower,
  validateEventConfiguration
} from "../index";
import {
  amountFor,
  countFor,
  expectDomainError,
  lastHighlight,
  makeSeason,
  memberIdByName
} from "./fixtures";

describe("Highlight-Ereignisse (§3, §4)", () => {
  it("erfasst ein Einzel-Highlight mit genau einem Werfer und Preiszuordnung", () => {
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

    const event = lastHighlight(season);
    expect(event.eventType).toBe("single");
    expect(event.ruleId).toBe(1);
    expect(event.throwers).toHaveLength(1);
    expect(event.throwers[0].displayNameSnapshot).toBe("Hannes");
  });

  it("erfasst ein Doppel-Shortleg als genau ein Ereignis mit zwei Werfern", () => {
    let season = makeSeason();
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

    expect(season.highlights).toHaveLength(1);
    const event = lastHighlight(season);
    expect(event.eventType).toBe("double");
    expect(event.category).toBe("shortleg");
    expect(event.throwers).toHaveLength(2);
    expect(event.throwers.map((thrower) => thrower.throwerOrder)).toEqual([1, 2]);

    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(1);
    expect(statistics.doubleShortlegs).toBe(1);
    expect(
      countFor(statistics.byThrower, memberIdByName(season, "Hannes"))
    ).toBe(1);
    expect(
      countFor(statistics.byThrower, memberIdByName(season, "Maurice"))
    ).toBe(1);
  });

  it("lehnt denselben Spieler auf beiden Werferpositionen ab", () => {
    const season = makeSeason();
    const hannesId = memberIdByName(season, "Hannes");
    expectDomainError(
      () => validateEventConfiguration("shortleg", "double", [hannesId, hannesId]),
      "DUPLICATE_THROWER"
    );
  });

  it("lehnt drei Werfer ab", () => {
    expectDomainError(
      () => validateEventConfiguration("shortleg", "double", [1, 2, 3]),
      "INVALID_THROWER_COUNT"
    );
    expectDomainError(
      () => validateEventConfiguration("shortleg", "single", [1, 2]),
      "INVALID_THROWER_COUNT"
    );
  });

  it("lehnt Highscore und Highfinish als Doppel ab", () => {
    expectDomainError(
      () => validateEventConfiguration("highscore", "double", [1, 2]),
      "DOUBLE_REQUIRES_SHORTLEG"
    );
    expectDomainError(
      () => validateEventConfiguration("highfinish", "double", [1, 2]),
      "DOUBLE_REQUIRES_SHORTLEG"
    );
  });

  it("lehnt halbe Highlight-Werte ab", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    expectDomainError(
      () =>
        addSingleHighlight(season, {
          gameDayId: season.gameDays[0].id,
          category: "shortleg",
          numericValue: 17.5,
          throwerMemberId: memberIdByName(season, "Hannes")
        }),
      "INVALID_HIGHLIGHT_VALUE"
    );
  });

  it("speichert keinen Preis und keine ereignisbezogene Doppel-Option", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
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

    const event = lastHighlight(season);
    expect("pricePerPayerCents" in event).toBe(false);
    expect("priceCents" in event).toBe(false);
    expect("doubleBillingMode" in event).toBe(false);
  });
});

describe("Bearbeiten von Highlights (§6.5)", () => {
  it("ordnet nach Wertänderung neu zu oder markiert als unzugeordnet", () => {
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

    season = updateHighlightValue(season, lastHighlight(season).id, 20);
    expect(lastHighlight(season).ruleId).toBe(2);

    season = updateHighlightValue(season, lastHighlight(season).id, 30);
    expect(lastHighlight(season).ruleId).toBeNull();

    const billing = calculateSeasonBilling(season);
    expect(billing.totalCents).toBe(0);
    expect(billing.incomplete).toBe(true);
  });

  it("behält eine inaktive zugeordnete Regel bei einer Wertänderung im Bereich", () => {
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

    season = updateHighlightValue(season, lastHighlight(season).id, 16);
    expect(lastHighlight(season).ruleId).toBe(1);
  });

  it("berechnet Beiträge nach einer Werferänderung neu", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    const hannesId = memberIdByName(season, "Hannes");
    const mauriceId = memberIdByName(season, "Maurice");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannesId
    });

    let billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, hannesId)).toBe(0);
    expect(amountFor(billing.memberTotals, mauriceId)).toBe(50);

    season = updateSingleHighlightThrower(
      season,
      lastHighlight(season).id,
      mauriceId
    );
    billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, hannesId)).toBe(50);
    expect(amountFor(billing.memberTotals, mauriceId)).toBe(0);
  });

  it("löscht ein einzelnes Highlight", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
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

    season = deleteHighlight(season, lastHighlight(season).id);
    expect(season.highlights).toHaveLength(0);
    expect(calculateSeasonBilling(season).totalCents).toBe(0);
  });
});
