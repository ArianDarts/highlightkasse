import { describe, expect, it } from "vitest";
import {
  addHighlights,
  addPriceRule,
  addSingleHighlight,
  calculateHighlightStatistics,
  calculateSeasonBilling,
  retainHighlightPrice,
  type Season
} from "../index";
import {
  expectDomainError,
  makeSeason,
  memberIdByName
} from "./fixtures";

function seasonWithRules(): Season {
  let season = makeSeason();
  season = addPriceRule(season, {
    id: 1,
    category: "highscore",
    rangeMin: 171,
    rangeMax: 180,
    pricePerPayerCents: 50
  });
  season = addPriceRule(season, {
    id: 2,
    category: "highfinish",
    rangeMin: 100,
    rangeMax: 129,
    pricePerPayerCents: 60
  });
  season = addPriceRule(season, {
    id: 3,
    category: "shortleg",
    rangeMin: 15,
    rangeMax: 17,
    pricePerPayerCents: 50
  });
  season = addPriceRule(season, {
    id: 4,
    category: "shortleg",
    rangeMin: 18,
    rangeMax: 20,
    pricePerPayerCents: 100
  });
  return season;
}

describe("Batch-Anlage von Highlights", () => {
  it("legt bei Anzahl 1 je ein Ereignis aller Highlight-Typen an", () => {
    let season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    season = addHighlights(season, {
      gameDayId,
      category: "highscore",
      eventType: "single",
      numericValue: 180,
      throwerMemberIds: [hannes],
      count: 1
    });
    season = addHighlights(season, {
      gameDayId,
      category: "highfinish",
      eventType: "single",
      numericValue: 110,
      throwerMemberIds: [hannes],
      count: 1
    });
    season = addHighlights(season, {
      gameDayId,
      category: "shortleg",
      eventType: "single",
      numericValue: 17,
      throwerMemberIds: [hannes],
      count: 1
    });
    season = addHighlights(season, {
      gameDayId,
      category: "shortleg",
      eventType: "double",
      numericValue: 20,
      throwerMemberIds: [hannes, maurice],
      count: 1
    });

    expect(season.highlights).toHaveLength(4);
    expect(season.highlights.map((event) => event.category)).toEqual([
      "highscore",
      "highfinish",
      "shortleg",
      "shortleg"
    ]);
    expect(season.highlights.map((event) => event.eventType)).toEqual([
      "single",
      "single",
      "single",
      "double"
    ]);
    expect(season.highlights.map((event) => event.ruleId)).toEqual([
      1, 2, 3, 4
    ]);
    expect(
      season.highlights[3].throwers.map((thrower) => thrower.memberId)
    ).toEqual([hannes, maurice]);
  });

  it("verhält sich bei Anzahl 1 wie die bestehende Einzelanlage", () => {
    const base = seasonWithRules();
    const gameDayId = base.gameDays[0].id;
    const hannes = memberIdByName(base, "Hannes");

    const viaSingle = addSingleHighlight(base, {
      gameDayId,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });
    const viaBatch = addHighlights(base, {
      gameDayId,
      category: "shortleg",
      eventType: "single",
      numericValue: 17,
      throwerMemberIds: [hannes],
      count: 1
    });

    const singleEvent = viaSingle.highlights[0];
    const batchEvent = viaBatch.highlights[0];

    expect(batchEvent.id).toBe(singleEvent.id);
    expect(batchEvent.category).toBe(singleEvent.category);
    expect(batchEvent.eventType).toBe(singleEvent.eventType);
    expect(batchEvent.numericValue).toBe(singleEvent.numericValue);
    expect(batchEvent.ruleId).toBe(singleEvent.ruleId);
    expect(batchEvent.throwers).toEqual(singleEvent.throwers);
  });

  it("verwendet ohne ausdrückliche Anzahl den Standardwert 1", () => {
    let season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");

    season = addHighlights(season, {
      gameDayId,
      category: "highscore",
      eventType: "single",
      numericValue: 180,
      throwerMemberIds: [hannes]
    });

    expect(season.highlights).toHaveLength(1);
  });

  it("legt mehrere Highscores, Highfinishes und Shortlegs eigenständig an", () => {
    let season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");

    season = addHighlights(season, {
      gameDayId,
      category: "highscore",
      eventType: "single",
      numericValue: 180,
      throwerMemberIds: [hannes],
      count: 3
    });
    season = addHighlights(season, {
      gameDayId,
      category: "highfinish",
      eventType: "single",
      numericValue: 110,
      throwerMemberIds: [hannes],
      count: 2
    });
    season = addHighlights(season, {
      gameDayId,
      category: "shortleg",
      eventType: "single",
      numericValue: 17,
      throwerMemberIds: [hannes],
      count: 2
    });

    expect(season.highlights).toHaveLength(7);
    expect(
      new Set(season.highlights.map((event) => event.id)).size
    ).toBe(7);

    const highscores = season.highlights.filter(
      (event) => event.category === "highscore"
    );
    expect(highscores).toHaveLength(3);
    expect(highscores.every((event) => event.ruleId === 1)).toBe(true);

    const highfinishes = season.highlights.filter(
      (event) => event.category === "highfinish"
    );
    expect(highfinishes).toHaveLength(2);
    expect(highfinishes.every((event) => event.ruleId === 2)).toBe(true);

    const shortlegs = season.highlights.filter(
      (event) => event.category === "shortleg"
    );
    expect(shortlegs).toHaveLength(2);
    expect(shortlegs.every((event) => event.ruleId === 3)).toBe(true);

    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(7);
    expect(
      calculateSeasonBilling(season).gameDays[0].eventBillings
    ).toHaveLength(7);
  });

  it("legt bei Anzahl 2 zwei eigenständige Doppel-Shortlegs mit denselben Werfern an", () => {
    let season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    season = addHighlights(season, {
      gameDayId,
      category: "shortleg",
      eventType: "double",
      numericValue: 20,
      throwerMemberIds: [hannes, maurice],
      count: 2
    });

    expect(season.highlights).toHaveLength(2);
    const [first, second] = season.highlights;
    expect(first.id).not.toBe(second.id);
    expect(first.ruleId).toBe(4);
    expect(second.ruleId).toBe(4);
    expect(first.throwers.map((thrower) => thrower.memberId)).toEqual([
      hannes,
      maurice
    ]);
    expect(second.throwers.map((thrower) => thrower.memberId)).toEqual([
      hannes,
      maurice
    ]);

    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(2);
    expect(statistics.doubleShortlegs).toBe(2);

    const billing = calculateSeasonBilling(season);
    const eventBillings = billing.gameDays[0].eventBillings;
    expect(eventBillings).toHaveLength(2);
    expect(new Set(eventBillings.map((event) => event.eventId)).size).toBe(2);
    // 7 Mitglieder, 2 Werfer beitragsfrei, 5 zahlen je 100 Cent, 2 Ereignisse.
    expect(billing.gameDays[0].totalCents).toBe(1000);
  });

  it("lehnt ungültige Anzahlen ab und legt nichts an", () => {
    const invalidCounts: unknown[] = [
      0,
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "2"
    ];

    for (const count of invalidCounts) {
      const season = seasonWithRules();
      const hannes = memberIdByName(season, "Hannes");

      expectDomainError(
        () =>
          addHighlights(season, {
            gameDayId: season.gameDays[0].id,
            category: "highscore",
            eventType: "single",
            numericValue: 180,
            throwerMemberIds: [hannes],
            count: count as number
          }),
        "INVALID_INPUT"
      );
      expect(season.highlights).toHaveLength(0);
    }
  });

  it("lehnt ungültige Werferkombinationen ab und legt nichts an", () => {
    const season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId,
          category: "shortleg",
          eventType: "single",
          numericValue: 17,
          throwerMemberIds: [hannes, maurice],
          count: 2
        }),
      "INVALID_THROWER_COUNT"
    );

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId,
          category: "shortleg",
          eventType: "double",
          numericValue: 20,
          throwerMemberIds: [hannes],
          count: 2
        }),
      "INVALID_THROWER_COUNT"
    );

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId,
          category: "shortleg",
          eventType: "double",
          numericValue: 20,
          throwerMemberIds: [hannes, maurice, memberIdByName(season, "Nico")],
          count: 2
        }),
      "INVALID_THROWER_COUNT"
    );

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId,
          category: "shortleg",
          eventType: "double",
          numericValue: 20,
          throwerMemberIds: [hannes, hannes],
          count: 2
        }),
      "DUPLICATE_THROWER"
    );

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId,
          category: "highscore",
          eventType: "double",
          numericValue: 180,
          throwerMemberIds: [hannes, maurice],
          count: 2
        }),
      "DOUBLE_REQUIRES_SHORTLEG"
    );

    expect(season.highlights).toHaveLength(0);
  });

  it("bricht bei einem ungültigen Werfer vollständig ab", () => {
    let season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");

    season = addSingleHighlight(season, {
      gameDayId,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });
    const existing = season.highlights[0];

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId,
          category: "shortleg",
          eventType: "single",
          numericValue: 17,
          throwerMemberIds: [999],
          count: 3
        }),
      "NOT_FOUND"
    );

    expect(season.highlights).toHaveLength(1);
    expect(season.highlights[0]).toBe(existing);
  });

  it("bricht bei einem ungültigen Wert vollständig ab", () => {
    let season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");

    season = addSingleHighlight(season, {
      gameDayId,
      category: "highscore",
      numericValue: 180,
      throwerMemberId: hannes
    });
    const existing = season.highlights[0];

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId,
          category: "highscore",
          eventType: "single",
          numericValue: 180.5,
          throwerMemberIds: [hannes],
          count: 3
        }),
      "INVALID_HIGHLIGHT_VALUE"
    );

    expect(season.highlights).toHaveLength(1);
    expect(season.highlights[0]).toBe(existing);
  });

  it("lehnt einen unbekannten Spieltag ab", () => {
    const season = seasonWithRules();
    const hannes = memberIdByName(season, "Hannes");

    expectDomainError(
      () =>
        addHighlights(season, {
          gameDayId: 999,
          category: "highscore",
          eventType: "single",
          numericValue: 180,
          throwerMemberIds: [hannes],
          count: 2
        }),
      "NOT_FOUND"
    );

    expect(season.highlights).toHaveLength(0);
  });

  it("lässt bestehende Highlights einschließlich beibehaltener Preise unverändert", () => {
    let season = seasonWithRules();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    season = addSingleHighlight(season, {
      gameDayId,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });
    const retained = retainHighlightPrice(
      season.highlights[0],
      season.priceRules,
      "2026-12-09T00:00:00.000Z"
    );
    season = { ...season, highlights: [retained] };
    const existing = season.highlights[0];

    season = addHighlights(season, {
      gameDayId,
      category: "shortleg",
      eventType: "double",
      numericValue: 20,
      throwerMemberIds: [hannes, maurice],
      count: 2
    });

    expect(season.highlights).toHaveLength(3);
    expect(season.highlights[0]).toBe(existing);
    expect(season.highlights[0].ruleId).toBe(3);
    expect(season.highlights[0].retainedPricePerPayerCents).toBe(50);
    expect(season.highlights[0].retainedRuleId).toBe(3);
    expect(season.highlights[0].retainedRangeMin).toBe(15);
    expect(season.highlights[0].retainedRangeMax).toBe(17);
    expect(season.highlights[0].retainedCategory).toBe("shortleg");
    expect(season.highlights[0].retainedAt).toBe(
      "2026-12-09T00:00:00.000Z"
    );
  });
});
