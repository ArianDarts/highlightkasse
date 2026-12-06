import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addPriceRule,
  addSingleHighlight,
  archiveMember,
  calculateHighlightStatistics,
  calculateMemberStatistics,
  calculateRuleStatistics,
  calculateSeasonOverview
} from "../index";
import {
  addStandardBillingHighlights,
  addStandardRules,
  makeSeason,
  memberIdByName
} from "./fixtures";

function memberRow(
  overview: ReturnType<typeof calculateSeasonOverview>,
  season: ReturnType<typeof makeSeason>,
  name: string
) {
  const memberId = memberIdByName(season, name);
  const row = overview.members.find((entry) => entry.memberId === memberId);
  if (!row) {
    throw new Error(`Mitglied „${name}“ fehlt in der Übersicht.`);
  }
  return row;
}

describe("Saisonweite Gesamtübersicht (§8)", () => {
  it("liefert Gesamtzahlen, Mitglieder-Soll und Kategorieaufschlüsselung", () => {
    const season = addStandardBillingHighlights(addStandardRules(makeSeason()));
    const overview = calculateSeasonOverview(season);

    expect(overview.profileName).toBe("Testmannschaft");
    expect(overview.seasonLabel).toBe("2026/27");
    expect(overview.gameDayCount).toBe(1);
    expect(overview.memberCount).toBe(7);
    expect(overview.highlightCount).toBe(3);
    expect(overview.totalCents).toBe(780);
    expect(overview.incomplete).toBe(false);
    expect(overview.unassignedCount).toBe(0);
    expect(overview.byCategory).toEqual({
      highscore: 0,
      highfinish: 1,
      shortleg: 2
    });
    expect(overview.byCategoryAmounts).toEqual({
      highscore: 0,
      highfinish: 360,
      shortleg: 420
    });

    expect(memberRow(overview, season, "Hannes")).toMatchObject({
      totalCents: 80,
      highlightCount: 1,
      status: "active",
      incomplete: false
    });
    expect(memberRow(overview, season, "Eugen").totalCents).toBe(130);
  });

  it("aggregiert mehrere Spieltage und behält archivierte Mitglieder mit Historie", () => {
    let season = addStandardRules(makeSeason());
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");

    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });
    season = archiveMember(season, maurice, "B", "2026-02-01T00:00:00.000Z");
    season = addGameDay(season, { name: "Spieltag 2" });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[1].id,
      category: "highfinish",
      numericValue: 110,
      throwerMemberId: nico
    });

    const overview = calculateSeasonOverview(season);

    expect(overview.gameDayCount).toBe(2);
    expect(overview.highlightCount).toBe(2);
    expect(overview.totalCents).toBe(600);

    const archived = memberRow(overview, season, "Maurice");
    expect(archived.status).toBe("archived");
    expect(archived.archiveOption).toBe("B");
    expect(archived.totalCents).toBe(50);

    expect(memberRow(overview, season, "Hannes").totalCents).toBe(60);
    expect(memberRow(overview, season, "Nico").totalCents).toBe(50);
    expect(memberRow(overview, season, "Eugen").totalCents).toBe(110);

    const secondDay = overview.gameDays.find((day) => day.position === 2);
    expect(secondDay?.totalCents).toBe(300);
    expect(secondDay?.highlightCount).toBe(1);
  });

  it("kennzeichnet unvollständige Summen ohne Ersatzpreis", () => {
    let season = makeSeason();
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "highscore",
      numericValue: 200,
      throwerMemberId: memberIdByName(season, "Sven")
    });

    const overview = calculateSeasonOverview(season);

    expect(overview.totalCents).toBe(0);
    expect(overview.highlightCount).toBe(1);
    expect(overview.unassignedCount).toBe(1);
    expect(overview.incomplete).toBe(true);
    expect(overview.byCategoryAmounts.highscore).toBe(0);

    const sven = memberRow(overview, season, "Sven");
    expect(sven.totalCents).toBe(0);
    expect(sven.highlightCount).toBe(1);
    // Sven ist Werfer des unzugeordneten Einzel-Highlights und zahlt dafür
    // unabhängig vom Preis nichts; sein Soll ist vollständig.
    expect(sven.incomplete).toBe(false);

    // Nicht werfende, beitragspflichtige Mitglieder hätten einen unbekannten
    // Betrag zahlen müssen; ihr Soll ist unvollständig.
    const hannes = memberRow(overview, season, "Hannes");
    expect(hannes.incomplete).toBe(true);
  });

  it("zählt ein unzugeordnetes Doppel-Shortleg gesamt einmal und persönlich zweimal", () => {
    let season = makeSeason();
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    season = addDoubleShortleg(season, {
      gameDayId: season.gameDays[0].id,
      numericValue: 17,
      throwerMemberIds: [hannes, maurice]
    });

    const overview = calculateSeasonOverview(season);
    const statistics = calculateHighlightStatistics(season);
    const memberStatistics = calculateMemberStatistics(season);

    expect(overview.highlightCount).toBe(1);
    expect(overview.byCategory.shortleg).toBe(1);
    expect(statistics.totalHighlights).toBe(1);
    expect(statistics.doubleShortlegs).toBe(1);
    expect(statistics.byThrower).toEqual(
      expect.arrayContaining([
        { memberId: hannes, count: 1 },
        { memberId: maurice, count: 1 }
      ])
    );

    const personal = memberStatistics.members.filter(
      (entry) => entry.memberId === hannes || entry.memberId === maurice
    );
    expect(personal).toHaveLength(2);
    for (const entry of personal) {
      expect(entry.total).toBe(1);
      expect(entry.doubleShortlegs).toBe(1);
      expect(entry.byCategory.shortleg).toBe(1);
      expect(entry.unassignedCount).toBe(1);
    }
    expect(memberStatistics.unassignedCount).toBe(1);
  });
});

describe("Statistik je Mitglied und Regel (§8.4)", () => {
  function statisticsSeason() {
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

    return season;
  }

  it("filtert persönliche Statistiken nach Spieltag, Kategorie und Mitglied", () => {
    const season = statisticsSeason();
    const firstDay = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");

    const firstDayStatistics = calculateMemberStatistics(season, {
      gameDayId: firstDay
    });
    const firstDayById = new Map(
      firstDayStatistics.members.map((entry) => [entry.memberId, entry])
    );
    expect(firstDayById.get(hannes)?.total).toBe(1);
    expect(firstDayById.get(maurice)?.total).toBe(1);
    expect(firstDayById.get(nico)?.total).toBe(1);

    const shortlegs = calculateMemberStatistics(season, {
      category: "shortleg"
    });
    expect(
      shortlegs.members.find((entry) => entry.memberId === hannes)?.total
    ).toBe(1);

    const byHannes = calculateMemberStatistics(season, {
      memberId: hannes
    });
    expect(byHannes.members).toHaveLength(1);
    expect(byHannes.members[0]).toMatchObject({
      memberId: hannes,
      total: 2,
      byCategory: { highscore: 0, highfinish: 1, shortleg: 1 }
    });
    expect(byHannes.members[0].byRule).toEqual([
      { ruleId: 1, count: 1 },
      { ruleId: 3, count: 1 }
    ]);
  });

  it("zählt Regeln saisonweit und weist unzugeordnete Highlights separat aus", () => {
    const season = statisticsSeason();
    const ruleStatistics = calculateRuleStatistics(season);

    expect(ruleStatistics.rules).toEqual([
      expect.objectContaining({ ruleId: 3, count: 1 }),
      expect.objectContaining({ ruleId: 1, count: 1 }),
      expect.objectContaining({ ruleId: 2, count: 1 })
    ]);
    expect(ruleStatistics.unassignedCount).toBe(0);
  });
});
