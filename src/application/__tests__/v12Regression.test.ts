import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addHighlights,
  addMember,
  addPriceRule,
  addSingleHighlight,
  calculateHighlightStatistics,
  calculateSeasonBilling,
  renameTeamProfile,
  resolveHighlightPrice,
  setGameDayDoubleBillingMode,
  setGameDayMemberLiability,
  updatePriceRule,
  type Season
} from "../../domain";
import { MemoryGateway } from "../../test/memoryGateway";
import { ProfileSession } from "../profile";

const PATH = "/tmp/regression-1.2.0.hkc";

function memberIdByName(season: Season, name: string): number {
  const member = season.members.find(
    (candidate) => candidate.displayName === name
  );
  if (!member) {
    throw new Error(`Mitglied „${name}“ wurde nicht gefunden.`);
  }
  return member.id;
}

function amountFor(
  totals: ReadonlyArray<{ memberId: number; cents: number }>,
  memberId: number
): number {
  return totals.find((entry) => entry.memberId === memberId)?.cents ?? 0;
}

function liabilityFor(
  season: Season,
  gameDayId: number,
  memberId: number
): boolean | undefined {
  return season.gameDayMembers.find(
    (snapshot) =>
      snapshot.gameDayId === gameDayId && snapshot.memberId === memberId
  )?.isLiable;
}

describe("Regression 1.2.0 – Zusammenspiel der neuen Funktionen mit V1.1", () => {
  it("erhält Preisbeibehaltung, Beitragspflicht, Batch-Anlage und Umbenennung über Speichern und Wiederöffnen", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.create(gateway, {
      path: PATH,
      profileName: "Regressionsteam",
      seasonLabel: "2026/27"
    });

    for (const name of ["Alice", "Bob", "Carla", "Dana"]) {
      await session.update((current) =>
        addMember(current, { displayName: name })
      );
    }

    let season = await session.update((current) =>
      addPriceRule(current, {
        category: "shortleg",
        rangeMin: 15,
        rangeMax: 17,
        pricePerPayerCents: 50
      })
    );
    season = await session.update((current) =>
      addPriceRule(current, {
        category: "shortleg",
        rangeMin: 18,
        rangeMax: 20,
        pricePerPayerCents: 100
      })
    );
    season = await session.update((current) =>
      addGameDay(current, { name: "Spieltag 1" })
    );

    const gameDayId = season.gameDays[0].id;
    const alice = memberIdByName(season, "Alice");
    const bob = memberIdByName(season, "Bob");
    const carla = memberIdByName(season, "Carla");
    const dana = memberIdByName(season, "Dana");

    season = await session.update((current) =>
      setGameDayDoubleBillingMode(current, gameDayId, "half_each")
    );
    season = await session.update((current) =>
      setGameDayMemberLiability(current, gameDayId, alice, false)
    );
    season = await session.update((current) =>
      setGameDayMemberLiability(current, gameDayId, dana, false)
    );

    // WP2/WP3: Mehrfachanlage mit derselben Preisregelzuordnung.
    season = await session.update((current) =>
      addHighlights(current, {
        gameDayId,
        category: "shortleg",
        eventType: "single",
        numericValue: 17,
        throwerMemberIds: [alice],
        count: 2
      })
    );
    season = await session.update((current) =>
      addHighlights(current, {
        gameDayId,
        category: "shortleg",
        eventType: "double",
        numericValue: 20,
        throwerMemberIds: [bob, carla],
        count: 2
      })
    );
    expect(season.highlights).toHaveLength(4);

    // WP1: Umbenennung über den regulären Persistenzpfad.
    season = await session.update((current) =>
      renameTeamProfile(current, "Regressionsteam 2026")
    );

    const singleRuleId = season.priceRules.find(
      (rule) => rule.category === "shortleg" && rule.rangeMin === 15
    )!.id;
    const doubleRuleId = season.priceRules.find(
      (rule) => rule.category === "shortleg" && rule.rangeMin === 18
    )!.id;

    // V1.1: Preisänderungen mit ausdrücklicher Beibehaltung.
    season = await session.update((current) =>
      updatePriceRule(
        current,
        singleRuleId,
        { pricePerPayerCents: 70 },
        "retain"
      )
    );
    season = await session.update((current) =>
      updatePriceRule(
        current,
        doubleRuleId,
        { pricePerPayerCents: 120 },
        "retain"
      )
    );

    const retainedSingles = season.highlights.slice(0, 2);
    expect(
      retainedSingles.every(
        (highlight) =>
          highlight.retainedPricePerPayerCents === 50 &&
          highlight.retainedRuleId === singleRuleId &&
          highlight.retainedCategory === "shortleg"
      )
    ).toBe(true);
    const retainedDoubles = season.highlights.slice(2, 4);
    expect(
      retainedDoubles.every(
        (highlight) =>
          highlight.retainedPricePerPayerCents === 100 &&
          highlight.retainedRuleId === doubleRuleId &&
          highlight.retainedCategory === "shortleg"
      )
    ).toBe(true);

    // Neue Highlights erhalten die aktuell gültige Regel, keine Beibehaltung.
    season = await session.update((current) =>
      addSingleHighlight(current, {
        gameDayId,
        category: "shortleg",
        numericValue: 17,
        throwerMemberId: bob
      })
    );
    const freshHighlight = season.highlights[4];
    expect(freshHighlight.ruleId).toBe(singleRuleId);
    expect(freshHighlight.retainedPricePerPayerCents ?? null).toBeNull();
    expect(resolveHighlightPrice(freshHighlight, season.priceRules)).toMatchObject(
      {
        ruleId: singleRuleId,
        pricePerPayerCents: 70,
        retained: false
      }
    );

    // WP4/WP5: Beitragspflicht wirkt auf die Abrechnung, nicht auf die
    // Preiszuordnung; das nicht beitragspflichtige Alice bleibt Werferin.
    const billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, alice)).toBe(0);
    expect(amountFor(billing.memberTotals, dana)).toBe(0);
    expect(amountFor(billing.memberTotals, bob)).toBe(200);
    expect(amountFor(billing.memberTotals, carla)).toBe(270);
    expect(billing.totalCents).toBe(470);

    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(5);
    expect(statistics.doubleShortlegs).toBe(2);
    expect(statistics.unassignedCount).toBe(0);
    expect(statistics.byRule).toEqual([
      { ruleId: singleRuleId, count: 3 },
      { ruleId: doubleRuleId, count: 2 }
    ]);

    // Schließen und erneut öffnen: alle neuen und alten Zustände bleiben
    // gemeinsam erhalten.
    await session.close();
    const reopened = await ProfileSession.open(gateway, PATH);
    const reloaded = reopened.season;
    expect(reloaded.profile.profileName).toBe("Regressionsteam 2026");
    expect(liabilityFor(reloaded, gameDayId, alice)).toBe(false);
    expect(liabilityFor(reloaded, gameDayId, dana)).toBe(false);
    expect(liabilityFor(reloaded, gameDayId, bob)).toBe(true);
    expect(liabilityFor(reloaded, gameDayId, carla)).toBe(true);

    expect(
      reloaded.highlights.slice(0, 2).every(
        (highlight) => highlight.retainedPricePerPayerCents === 50
      )
    ).toBe(true);
    expect(
      reloaded.highlights.slice(2, 4).every(
        (highlight) => highlight.retainedPricePerPayerCents === 100
      )
    ).toBe(true);
    expect(reloaded.highlights[4].retainedPricePerPayerCents ?? null).toBeNull();
    expect(calculateSeasonBilling(reloaded).totalCents).toBe(470);

    // V1.1: Eine spätere vollständige Neuberechnung beendet die Beibehaltung
    // und aktualisiert alle Preise, ohne Beitragspflicht oder Werfer zu
    // verändern.
    const recalculated = await reopened.update((current) =>
      updatePriceRule(
        current,
        singleRuleId,
        { pricePerPayerCents: 90 },
        "recalculate"
      )
    );
    expect(
      recalculated.highlights.every(
        (highlight) =>
          highlight.retainedPricePerPayerCents === null &&
          highlight.retainedRuleId === null &&
          highlight.retainedAt === null
      )
    ).toBe(true);
    expect(liabilityFor(recalculated, gameDayId, alice)).toBe(false);
    expect(liabilityFor(recalculated, gameDayId, dana)).toBe(false);
    expect(calculateSeasonBilling(recalculated).totalCents).toBe(690);
  });
});
