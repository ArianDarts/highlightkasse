import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  calculateHighlightStatistics,
  calculateSeasonBilling,
  setGameDayDoubleBillingMode,
  setGameDayMemberLiability
} from "../index";
import {
  addStandardBillingHighlights,
  addStandardRules,
  amountFor,
  countFor,
  lastHighlight,
  makeSeason,
  memberIdByName
} from "./fixtures";

function makeDoubleSeason(
  mode: "exempt_both" | "half_each",
  pricePerPayerCents: number
) {
  let season = makeSeason({ defaultDoubleBillingMode: mode });
  season = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 18,
    rangeMax: 20,
    pricePerPayerCents
  });
  season = addDoubleShortleg(season, {
    gameDayId: season.gameDays[0].id,
    numericValue: 20,
    throwerMemberIds: [
      memberIdByName(season, "Hannes"),
      memberIdByName(season, "Maurice")
    ]
  });
  return season;
}

describe("Einzel-Abrechnung (§2)", () => {
  it("berechnet das Beispiel mit sieben beitragspflichtigen Mitgliedern", () => {
    const season = addStandardBillingHighlights(addStandardRules(makeSeason()));
    const billing = calculateSeasonBilling(season);

    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");
    const eugen = memberIdByName(season, "Eugen");
    const sven = memberIdByName(season, "Sven");
    const markus = memberIdByName(season, "Markus");
    const christian = memberIdByName(season, "Christian");

    expect(amountFor(billing.memberTotals, hannes)).toBe(80);
    expect(amountFor(billing.memberTotals, maurice)).toBe(110);
    expect(amountFor(billing.memberTotals, nico)).toBe(70);
    expect(amountFor(billing.memberTotals, eugen)).toBe(130);
    expect(amountFor(billing.memberTotals, sven)).toBe(130);
    expect(amountFor(billing.memberTotals, markus)).toBe(130);
    expect(amountFor(billing.memberTotals, christian)).toBe(130);

    expect(billing.totalCents).toBe(780);
    expect(billing.gameDays[0].totalCents).toBe(780);
    expect(billing.byCategory).toEqual({
      highscore: 0,
      highfinish: 360,
      shortleg: 420
    });
    expect(billing.byRule).toEqual([
      { ruleId: 1, cents: 300 },
      { ruleId: 2, cents: 120 },
      { ruleId: 3, cents: 360 }
    ]);
  });

  it("lässt einen beitragspflichtigen Werfer für sein eigenes Ereignis nichts zahlen", () => {
    let season = addStandardRules(makeSeason());
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });

    const billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, hannes)).toBe(0);
    expect(amountFor(billing.memberTotals, maurice)).toBe(50);
    expect(billing.totalCents).toBe(6 * 50);
  });

  it("lässt einen nicht beitragspflichtigen Werfer nichts zahlen; alle Beitragspflichtigen zahlen voll", () => {
    let season = addStandardRules(makeSeason());
    season = addMember(season, { id: 8, displayName: "Gast" });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 8
    });

    const billing = calculateSeasonBilling(season);
    const event = billing.gameDays[0].eventBillings[0];
    expect(event.contributions).toHaveLength(7);
    expect(event.contributions.every((entry) => entry.cents === 50)).toBe(true);
    expect(billing.totalCents).toBe(7 * 50);
    expect(amountFor(billing.memberTotals, 8)).toBe(0);
  });

  it("wendet die Befreiung für jedes Ereignis separat an", () => {
    let season = addStandardRules(makeSeason());
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });

    const billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, hannes)).toBe(0);
    expect(amountFor(billing.memberTotals, maurice)).toBe(100);
    expect(billing.totalCents).toBe(2 * 6 * 50);
  });

  it("summiert die individuellen Beiträge eines Ereignisses zur Ereignissumme", () => {
    const season = addStandardBillingHighlights(addStandardRules(makeSeason()));
    const billing = calculateSeasonBilling(season);

    for (const day of billing.gameDays) {
      for (const event of day.eventBillings) {
        expect(event.totalCents).toBe(
          event.contributions.reduce((sum, entry) => sum + entry.cents, 0)
        );
      }
    }
  });
});

describe("Doppel-Shortleg (§3)", () => {
  it("berechnet Option A: beide Werfer vollständig beitragsfrei", () => {
    const season = makeDoubleSeason("exempt_both", 100);
    const billing = calculateSeasonBilling(season);
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");

    expect(amountFor(billing.memberTotals, hannes)).toBe(0);
    expect(amountFor(billing.memberTotals, maurice)).toBe(0);
    expect(amountFor(billing.memberTotals, nico)).toBe(100);
    expect(billing.totalCents).toBe(500);

    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(1);
    expect(statistics.doubleShortlegs).toBe(1);
    expect(countFor(statistics.byThrower, hannes)).toBe(1);
    expect(countFor(statistics.byThrower, maurice)).toBe(1);
  });

  it("berechnet Option B: jeder Werfer zahlt die Hälfte", () => {
    const season = makeDoubleSeason("half_each", 100);
    const billing = calculateSeasonBilling(season);
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");

    expect(amountFor(billing.memberTotals, hannes)).toBe(50);
    expect(amountFor(billing.memberTotals, maurice)).toBe(50);
    expect(amountFor(billing.memberTotals, nico)).toBe(100);
    expect(billing.totalCents).toBe(600);
  });

  it("rundet jeden halben Betrag einzeln auf", () => {
    const cases = [
      { price: 75, half: 38, total: 451 },
      { price: 101, half: 51, total: 607 },
      { price: 1, half: 1, total: 7 }
    ];

    for (const testCase of cases) {
      const season = makeDoubleSeason("half_each", testCase.price);
      const billing = calculateSeasonBilling(season);
      const hannes = memberIdByName(season, "Hannes");
      const maurice = memberIdByName(season, "Maurice");
      const nico = memberIdByName(season, "Nico");

      expect(amountFor(billing.memberTotals, hannes)).toBe(testCase.half);
      expect(amountFor(billing.memberTotals, maurice)).toBe(testCase.half);
      expect(amountFor(billing.memberTotals, nico)).toBe(testCase.price);
      expect(billing.totalCents).toBe(testCase.total);
    }
  });

  it("berücksichtigt einen nicht beitragspflichtigen Werfer bei Option A", () => {
    let season = makeSeason({ defaultDoubleBillingMode: "exempt_both" });
    season = addMember(season, { id: 8, displayName: "Gast" });
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 18,
      rangeMax: 20,
      pricePerPayerCents: 100
    });
    season = addDoubleShortleg(season, {
      gameDayId: season.gameDays[0].id,
      numericValue: 20,
      throwerMemberIds: [memberIdByName(season, "Hannes"), 8]
    });

    const billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, memberIdByName(season, "Hannes"))).toBe(
      0
    );
    expect(amountFor(billing.memberTotals, memberIdByName(season, "Nico"))).toBe(
      100
    );
    expect(billing.totalCents).toBe(600);
  });

  it("berücksichtigt einen nicht beitragspflichtigen Werfer bei Option B", () => {
    let season = makeSeason({ defaultDoubleBillingMode: "half_each" });
    season = addMember(season, { id: 8, displayName: "Gast" });
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 18,
      rangeMax: 20,
      pricePerPayerCents: 100
    });
    season = addDoubleShortleg(season, {
      gameDayId: season.gameDays[0].id,
      numericValue: 20,
      throwerMemberIds: [memberIdByName(season, "Hannes"), 8]
    });

    const billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, memberIdByName(season, "Hannes"))).toBe(
      50
    );
    expect(amountFor(billing.memberTotals, memberIdByName(season, "Nico"))).toBe(
      100
    );
    expect(billing.totalCents).toBe(650);
  });

  it("lässt bei zwei nicht beitragspflichtigen Werfern alle Beitragspflichtigen voll zahlen", () => {
    let season = makeSeason({ defaultDoubleBillingMode: "half_each" });
    season = addMember(season, { id: 8, displayName: "Gast 1" });
    season = addMember(season, { id: 9, displayName: "Gast 2" });
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 18,
      rangeMax: 20,
      pricePerPayerCents: 100
    });
    season = addDoubleShortleg(season, {
      gameDayId: season.gameDays[0].id,
      numericValue: 20,
      throwerMemberIds: [8, 9]
    });

    const billing = calculateSeasonBilling(season);
    expect(billing.totalCents).toBe(700);
    expect(
      billing.memberTotals
        .filter((entry) => entry.memberId <= 7)
        .every((entry) => entry.cents === 100)
    ).toBe(true);
  });

  it("berechnet nach Änderung der Spieltagseinstellung neu", () => {
    let season = makeDoubleSeason("exempt_both", 100);
    expect(calculateSeasonBilling(season).totalCents).toBe(500);

    season = setGameDayDoubleBillingMode(
      season,
      season.gameDays[0].id,
      "half_each"
    );
    expect(calculateSeasonBilling(season).totalCents).toBe(600);
  });

  it("zählt ein Doppel-Shortleg in der Gesamtstatistik nur einmal", () => {
    const season = makeDoubleSeason("exempt_both", 100);
    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(1);
    expect(statistics.doubleShortlegs).toBe(1);
    expect(statistics.singleHighlights).toBe(0);
  });
});

describe("Doppel-Shortleg mit individueller Beitragspflicht", () => {
  const constellations = [
    {
      label: "beide Werfer beitragspflichtig sind",
      liable: [true, true],
      firstCents: 50,
      secondCents: 50,
      totalCents: 600
    },
    {
      label: "nur der erste Werfer beitragspflichtig ist",
      liable: [true, false],
      firstCents: 50,
      secondCents: 0,
      totalCents: 550
    },
    {
      label: "nur der zweite Werfer beitragspflichtig ist",
      liable: [false, true],
      firstCents: 0,
      secondCents: 50,
      totalCents: 550
    },
    {
      label: "kein Werfer beitragspflichtig ist",
      liable: [false, false],
      firstCents: 0,
      secondCents: 0,
      totalCents: 500
    }
  ];

  for (const constellation of constellations) {
    it(`berechnet Option B, wenn ${constellation.label}`, () => {
      let season = makeDoubleSeason("half_each", 100);
      const gameDayId = season.gameDays[0].id;
      const hannes = memberIdByName(season, "Hannes");
      const maurice = memberIdByName(season, "Maurice");
      season = setGameDayMemberLiability(
        season,
        gameDayId,
        hannes,
        constellation.liable[0]
      );
      season = setGameDayMemberLiability(
        season,
        gameDayId,
        maurice,
        constellation.liable[1]
      );

      const billing = calculateSeasonBilling(season);
      expect(amountFor(billing.memberTotals, hannes)).toBe(
        constellation.firstCents
      );
      expect(amountFor(billing.memberTotals, maurice)).toBe(
        constellation.secondCents
      );

      // Unbeteiligte beitragspflichtige Mitglieder zahlen weiterhin voll.
      const otherMembers = season.members.filter(
        (member) => member.id !== hannes && member.id !== maurice
      );
      expect(otherMembers).toHaveLength(5);
      for (const member of otherMembers) {
        expect(amountFor(billing.memberTotals, member.id)).toBe(100);
      }
      expect(billing.totalCents).toBe(constellation.totalCents);
    });
  }

  it("behält die Rundung pro Person bei ausgeschalteter Beitragspflicht bei", () => {
    let season = makeDoubleSeason("half_each", 75);
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");
    season = setGameDayMemberLiability(season, gameDayId, maurice, false);

    const billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, hannes)).toBe(38);
    expect(amountFor(billing.memberTotals, maurice)).toBe(0);
    expect(amountFor(billing.memberTotals, nico)).toBe(75);
    expect(billing.totalCents).toBe(5 * 75 + 38);
  });
});

describe("Highlights ohne gültige Preisregel (§6, §7)", () => {
  it("erzeugt keinen Beitrag und markiert die Summen als unvollständig", () => {
    let season = makeSeason();
    const hannes = memberIdByName(season, "Hannes");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 30,
      throwerMemberId: hannes
    });

    expect(lastHighlight(season).ruleId).toBeNull();

    const billing = calculateSeasonBilling(season);
    const event = billing.gameDays[0].eventBillings[0];
    expect(event.valid).toBe(false);
    expect(event.pricePerPayerCents).toBeNull();
    expect(event.contributions).toEqual([]);
    expect(billing.totalCents).toBe(0);
    expect(billing.incomplete).toBe(true);
    expect(billing.gameDays[0].incomplete).toBe(true);
    expect(billing.unassignedEventIds).toEqual([lastHighlight(season).id]);
    expect(billing.memberTotals.every((entry) => entry.cents === 0)).toBe(true);

    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(1);
    expect(statistics.unassignedCount).toBe(1);
    expect(countFor(statistics.byThrower, hannes)).toBe(1);
  });

  it("markiert bei einem unzugeordneten Einzel-Highlight nur die Nicht-Werfer", () => {
    let season = makeSeason();
    const hannes = memberIdByName(season, "Hannes");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 30,
      throwerMemberId: hannes
    });

    const billing = calculateSeasonBilling(season);
    // Der einzelne Werfer zahlt unabhängig vom Preis nichts.
    expect(billing.incompleteMemberIds).not.toContain(hannes);
    expect(billing.incompleteMemberIds).toHaveLength(6);
  });

  it("markiert bei Option A nur die Nicht-Werfer als unvollständig", () => {
    let season = makeSeason({ defaultDoubleBillingMode: "exempt_both" });
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    season = addDoubleShortleg(season, {
      gameDayId: season.gameDays[0].id,
      numericValue: 20,
      throwerMemberIds: [hannes, maurice]
    });

    const billing = calculateSeasonBilling(season);
    expect(billing.incompleteMemberIds).not.toContain(hannes);
    expect(billing.incompleteMemberIds).not.toContain(maurice);
    expect(billing.incompleteMemberIds).toHaveLength(5);
  });

  it("markiert bei Option B alle Beitragspflichtigen als unvollständig", () => {
    let season = makeSeason({ defaultDoubleBillingMode: "half_each" });
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    season = addDoubleShortleg(season, {
      gameDayId: season.gameDays[0].id,
      numericValue: 20,
      throwerMemberIds: [hannes, maurice]
    });

    const billing = calculateSeasonBilling(season);
    expect(billing.incompleteMemberIds).toContain(hannes);
    expect(billing.incompleteMemberIds).toContain(maurice);
    expect(billing.incompleteMemberIds).toHaveLength(7);
  });

  it("wird nach Anlegen einer passenden aktiven Regel automatisch zugeordnet", () => {
    let season = makeSeason();
    const hannes = memberIdByName(season, "Hannes");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 30,
      throwerMemberId: hannes
    });
    expect(calculateSeasonBilling(season).incomplete).toBe(true);

    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 25,
      rangeMax: 35,
      pricePerPayerCents: 40
    });

    const billing = calculateSeasonBilling(season);
    expect(lastHighlight(season).ruleId).not.toBeNull();
    expect(billing.totalCents).toBe(6 * 40);
    expect(billing.incomplete).toBe(false);
    expect(billing.unassignedEventIds).toEqual([]);
  });
});

describe("Saisonaggregation (§7)", () => {
  it("summiert Spieltags-Sollbeträge zum Saison-Soll je Mitglied", () => {
    let season = addStandardRules(makeSeason());
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });
    season = addGameDay(season, { name: "Spieltag 2" });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[1].id,
      category: "highfinish",
      numericValue: 110,
      throwerMemberId: maurice
    });

    const billing = calculateSeasonBilling(season);
    expect(billing.gameDays[0].totalCents).toBe(300);
    expect(billing.gameDays[1].totalCents).toBe(360);
    expect(billing.totalCents).toBe(660);

    for (const member of season.members) {
      const dayOne = amountFor(billing.gameDays[0].memberTotals, member.id);
      const dayTwo = amountFor(billing.gameDays[1].memberTotals, member.id);
      expect(amountFor(billing.memberTotals, member.id)).toBe(dayOne + dayTwo);
    }

    expect(amountFor(billing.memberTotals, hannes)).toBe(60);
    expect(amountFor(billing.memberTotals, maurice)).toBe(50);
  });

  it("enthält keine Zahlungs-, Forderungs- oder Guthabendaten", () => {
    const season = addStandardBillingHighlights(addStandardRules(makeSeason()));
    const billing = calculateSeasonBilling(season);

    expect("payments" in billing).toBe(false);
    expect("openAmounts" in billing).toBe(false);
    expect("credits" in billing).toBe(false);
    expect("payments" in season).toBe(false);
  });
});
