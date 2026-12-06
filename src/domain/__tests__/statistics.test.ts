import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addPriceRule,
  addSingleHighlight,
  calculateHighlightStatistics
} from "../index";
import { countFor, makeSeason, memberIdByName } from "./fixtures";

function makeStatisticsSeason() {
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
  season = addPriceRule(season, {
    id: 3,
    category: "highfinish",
    rangeMin: 100,
    rangeMax: 129,
    pricePerPayerCents: 60
  });

  const hannes = memberIdByName(season, "Hannes");
  const maurice = memberIdByName(season, "Maurice");
  const nico = memberIdByName(season, "Nico");
  const sven = memberIdByName(season, "Sven");

  season = addSingleHighlight(season, {
    gameDayId: season.gameDays[0].id,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: hannes
  });
  season = addDoubleShortleg(season, {
    gameDayId: season.gameDays[0].id,
    numericValue: 20,
    throwerMemberIds: [maurice, nico]
  });
  season = addGameDay(season, { name: "Spieltag 2" });
  season = addSingleHighlight(season, {
    gameDayId: season.gameDays[1].id,
    category: "highfinish",
    numericValue: 110,
    throwerMemberId: hannes
  });
  season = addSingleHighlight(season, {
    gameDayId: season.gameDays[1].id,
    category: "highscore",
    numericValue: 200,
    throwerMemberId: sven
  });

  return season;
}

describe("Highlight-Statistik (§3, §7)", () => {
  it("zählt Doppel-Shortlegs gesamt einmal und persönlich für beide Werfer", () => {
    const season = makeStatisticsSeason();
    const statistics = calculateHighlightStatistics(season);

    expect(statistics.totalHighlights).toBe(4);
    expect(statistics.singleHighlights).toBe(3);
    expect(statistics.doubleShortlegs).toBe(1);
    expect(statistics.byCategory).toEqual({
      highscore: 1,
      highfinish: 1,
      shortleg: 2
    });

    expect(
      countFor(statistics.byThrower, memberIdByName(season, "Hannes"))
    ).toBe(2);
    expect(
      countFor(statistics.byThrower, memberIdByName(season, "Maurice"))
    ).toBe(1);
    expect(
      countFor(statistics.byThrower, memberIdByName(season, "Nico"))
    ).toBe(1);
    expect(
      countFor(statistics.byThrower, memberIdByName(season, "Sven"))
    ).toBe(1);
  });

  it("zählt auch unzugeordnete Highlights in den Anzahlen", () => {
    const season = makeStatisticsSeason();
    const statistics = calculateHighlightStatistics(season);

    expect(statistics.unassignedCount).toBe(1);
    expect(statistics.unassignedEventIds).toHaveLength(1);
    expect(statistics.byCategory.highscore).toBe(1);
  });

  it("gruppiert nach Regel und Spieltag", () => {
    const season = makeStatisticsSeason();
    const statistics = calculateHighlightStatistics(season);

    expect(statistics.byRule).toEqual([
      { ruleId: 1, count: 1 },
      { ruleId: 2, count: 1 },
      { ruleId: 3, count: 1 }
    ]);
    expect(statistics.byGameDay).toEqual([
      { gameDayId: season.gameDays[0].id, count: 2 },
      { gameDayId: season.gameDays[1].id, count: 2 }
    ]);
  });

  it("filtert optional nach Spieltag, Kategorie und Mitglied", () => {
    const season = makeStatisticsSeason();
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    const firstDay = calculateHighlightStatistics(season, {
      gameDayId: season.gameDays[0].id
    });
    expect(firstDay.totalHighlights).toBe(2);
    expect(firstDay.doubleShortlegs).toBe(1);

    const shortlegs = calculateHighlightStatistics(season, {
      category: "shortleg"
    });
    expect(shortlegs.totalHighlights).toBe(2);
    expect(shortlegs.byCategory.shortleg).toBe(2);

    const byHannes = calculateHighlightStatistics(season, {
      memberId: hannes
    });
    expect(byHannes.totalHighlights).toBe(2);

    const byMaurice = calculateHighlightStatistics(season, {
      memberId: maurice
    });
    expect(byMaurice.totalHighlights).toBe(1);
    expect(byMaurice.doubleShortlegs).toBe(1);
  });
});
