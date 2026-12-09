import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addMember,
  addSingleHighlight,
  calculateHighlightStatistics,
  calculateSeasonBilling,
  retainHighlightPrice,
  setGameDayMemberLiability
} from "../index";
import {
  addStandardRules,
  amountFor,
  countFor,
  expectDomainError,
  makeSeason,
  memberIdByName
} from "./fixtures";

function snapshotOf(
  season: ReturnType<typeof makeSeason>,
  gameDayId: number,
  memberId: number
) {
  return season.gameDayMembers.find(
    (snapshot) =>
      snapshot.gameDayId === gameDayId && snapshot.memberId === memberId
  );
}

describe("Beitragspflicht je Spieltag", () => {
  it("legt neue Spieltag-Snapshots standardmäßig beitragspflichtig an", () => {
    let season = makeSeason({ withGameDay: false });
    season = addGameDay(season, { id: 1, name: "Spieltag 1" });
    season = addMember(season, { id: 8, displayName: "Gast" });
    season = addGameDay(season, { id: 2, name: "Spieltag 2" });

    const dayOne = season.gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId === 1
    );
    const dayTwo = season.gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId === 2
    );

    expect(dayOne).toHaveLength(7);
    expect(dayOne.every((snapshot) => snapshot.isLiable)).toBe(true);
    expect(dayTwo).toHaveLength(8);
    expect(dayTwo.every((snapshot) => snapshot.isLiable)).toBe(true);
    expect(snapshotOf(season, 2, 8)?.isLiable).toBe(true);
  });

  it("schaltet die Beitragspflicht ein und aus, ohne andere Snapshot-Daten zu verändern", () => {
    const season = makeSeason();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const before = snapshotOf(season, gameDayId, hannes);
    expect(before?.isLiable).toBe(true);

    const disabled = setGameDayMemberLiability(
      season,
      gameDayId,
      hannes,
      false
    );
    const after = snapshotOf(disabled, gameDayId, hannes);
    expect(after).toEqual({ ...before!, isLiable: false });

    // Ursprüngliche Season bleibt unverändert.
    expect(season.gameDayMembers).not.toBe(disabled.gameDayMembers);
    expect(snapshotOf(season, gameDayId, hannes)).toBe(before);
    expect(snapshotOf(season, gameDayId, hannes)?.isLiable).toBe(true);

    // Ausschließlich der gewünschte Snapshot wird ersetzt.
    expect(disabled.gameDayMembers).toHaveLength(season.gameDayMembers.length);
    for (const snapshot of season.gameDayMembers) {
      const next = snapshotOf(disabled, snapshot.gameDayId, snapshot.memberId);
      if (
        snapshot.gameDayId === gameDayId &&
        snapshot.memberId === hannes
      ) {
        expect(next).toBe(after);
      } else {
        expect(next).toBe(snapshot);
      }
    }

    const enabled = setGameDayMemberLiability(
      disabled,
      gameDayId,
      hannes,
      true
    );
    expect(snapshotOf(enabled, gameDayId, hannes)?.isLiable).toBe(true);
  });

  it("lässt andere Spieltage und übrige Saisondaten vollständig unverändert", () => {
    let season = makeSeason();
    season = addGameDay(season, { id: 2, name: "Spieltag 2" });
    const hannes = memberIdByName(season, "Hannes");
    const otherSnapshots = season.gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId === 2
    );
    const gameDays = season.gameDays;
    const members = season.members;
    const priceRules = season.priceRules;
    const highlights = season.highlights;
    const profile = season.profile;

    const next = setGameDayMemberLiability(
      season,
      season.gameDays[0].id,
      hannes,
      false
    );

    const nextOtherSnapshots = next.gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId === 2
    );
    expect(nextOtherSnapshots).toHaveLength(otherSnapshots.length);
    nextOtherSnapshots.forEach((snapshot, index) => {
      expect(snapshot).toBe(otherSnapshots[index]);
    });
    expect(next.gameDays).toBe(gameDays);
    expect(next.members).toBe(members);
    expect(next.priceRules).toBe(priceRules);
    expect(next.highlights).toBe(highlights);
    expect(next.profile).toBe(profile);
  });

  it("meldet unbekannte Spieltage und fehlende Snapshots", () => {
    const season = makeSeason();
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");

    expectDomainError(
      () => setGameDayMemberLiability(season, 999, hannes, false),
      "NOT_FOUND"
    );

    const withLateMember = addMember(season, {
      id: 8,
      displayName: "Gast"
    });
    expectDomainError(
      () => setGameDayMemberLiability(withLateMember, gameDayId, 8, false),
      "NOT_FOUND"
    );
    expectDomainError(
      () => setGameDayMemberLiability(withLateMember, gameDayId, 999, false),
      "NOT_FOUND"
    );
  });

  it("erlaubt nicht beitragspflichtigen Mitgliedern weiterhin Highlights als Werfer", () => {
    let season = addStandardRules(makeSeason());
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    season = setGameDayMemberLiability(season, gameDayId, hannes, false);

    season = addSingleHighlight(season, {
      gameDayId,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannes
    });

    const statistics = calculateHighlightStatistics(season);
    expect(statistics.totalHighlights).toBe(1);
    expect(countFor(statistics.byThrower, hannes)).toBe(1);
    expect(statistics.byCategory.shortleg).toBe(1);

    const billing = calculateSeasonBilling(season);
    const event = billing.gameDays[0].eventBillings[0];
    expect(event.contributions).toHaveLength(6);
    expect(
      event.contributions.some((entry) => entry.memberId === hannes)
    ).toBe(false);
    expect(amountFor(billing.memberTotals, hannes)).toBe(0);
    expect(billing.totalCents).toBe(6 * 50);
  });

  it("berücksichtigt eine ausgeschaltete Beitragspflicht in der Mitgliederabrechnung", () => {
    let season = addStandardRules(makeSeason());
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
    const eugen = memberIdByName(season, "Eugen");
    season = setGameDayMemberLiability(season, gameDayId, eugen, false);

    season = addSingleHighlight(season, {
      gameDayId,
      category: "highfinish",
      numericValue: 110,
      throwerMemberId: hannes
    });

    const billing = calculateSeasonBilling(season);
    // 7 Mitglieder: Hannes als Werfer beitragsfrei, Eugen nicht
    // beitragspflichtig; die übrigen 5 zahlen je 60 Cent.
    expect(amountFor(billing.memberTotals, hannes)).toBe(0);
    expect(amountFor(billing.memberTotals, eugen)).toBe(0);
    expect(billing.totalCents).toBe(5 * 60);
    expect(billing.gameDays[0].memberTotals).toContainEqual({
      memberId: eugen,
      cents: 0
    });
    expect(calculateHighlightStatistics(season).totalHighlights).toBe(1);
  });

  it("lässt bestehende Highlights und beibehaltene Preise unverändert", () => {
    let season = addStandardRules(makeSeason());
    const gameDayId = season.gameDays[0].id;
    const hannes = memberIdByName(season, "Hannes");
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
    const before = season.highlights[0];

    const next = setGameDayMemberLiability(
      season,
      gameDayId,
      hannes,
      false
    );

    expect(next.highlights).toBe(season.highlights);
    expect(next.highlights[0]).toBe(before);
    expect(next.highlights[0].ruleId).toBe(1);
    expect(next.highlights[0].retainedPricePerPayerCents).toBe(50);
    expect(next.highlights[0].retainedRuleId).toBe(1);
    expect(next.highlights[0].retainedRangeMin).toBe(15);
    expect(next.highlights[0].retainedRangeMax).toBe(17);
    expect(next.highlights[0].retainedCategory).toBe("shortleg");
    expect(next.highlights[0].retainedAt).toBe(
      "2026-12-09T00:00:00.000Z"
    );

    const event = calculateSeasonBilling(next).gameDays[0].eventBillings[0];
    expect(event.retained).toBe(true);
    expect(event.pricePerPayerCents).toBe(50);
    expect(event.contributions).toHaveLength(6);
  });
});
