import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addPriceRule,
  addSingleHighlight,
  applyMemberDeletion,
  calculateHighlightStatistics,
  calculateMemberStatistics,
  calculateSeasonBilling,
  calculateSeasonOverview,
  deleteMember,
  previewMemberDeletion,
  updateHighlightValue,
  updatePriceRule,
  type Season
} from "../index";
import {
  amountFor,
  countFor,
  expectDomainError,
  makeSeason,
  memberIdByName
} from "./fixtures";

/**
 * Saison mit einem Einzel-Highlight, einem Doppel-Shortleg und einem
 * unbeteiligten Highlight. Hannes ist an den ersten beiden Ereignissen
 * beteiligt.
 */
function makeDeletionSeason(
  mode: "exempt_both" | "half_each" = "exempt_both"
): Season {
  let season = makeSeason({ defaultDoubleBillingMode: mode });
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

  season = addSingleHighlight(season, {
    id: 1,
    gameDayId: season.gameDays[0].id,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: memberIdByName(season, "Hannes")
  });
  season = addDoubleShortleg(season, {
    id: 2,
    gameDayId: season.gameDays[0].id,
    numericValue: 20,
    throwerMemberIds: [
      memberIdByName(season, "Hannes"),
      memberIdByName(season, "Maurice")
    ]
  });
  season = addSingleHighlight(season, {
    id: 3,
    gameDayId: season.gameDays[0].id,
    category: "highfinish",
    numericValue: 110,
    throwerMemberId: memberIdByName(season, "Nico")
  });

  return season;
}

function makeDoubleOnlySeason(
  mode: "exempt_both" | "half_each" = "half_each"
): Season {
  let season = makeSeason({ defaultDoubleBillingMode: mode });
  season = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 18,
    rangeMax: 20,
    pricePerPayerCents: 20
  });
  season = addDoubleShortleg(season, {
    id: 1,
    gameDayId: season.gameDays[0].id,
    numericValue: 20,
    throwerMemberIds: [
      memberIdByName(season, "Hannes"),
      memberIdByName(season, "Maurice")
    ]
  });
  return season;
}

function assertReferentiallyConsistent(season: Season): void {
  const memberIds = new Set(season.members.map((member) => member.id));

  for (const snapshot of season.gameDayMembers) {
    expect(memberIds.has(snapshot.memberId)).toBe(true);
  }

  for (const highlight of season.highlights) {
    expect(highlight.throwers).toHaveLength(
      highlight.eventType === "single" ? 1 : 2
    );
    for (const thrower of highlight.throwers) {
      expect(thrower.displayNameSnapshot.trim().length).toBeGreaterThan(0);
      if (thrower.memberId !== null) {
        expect(memberIds.has(thrower.memberId)).toBe(true);
      }
    }
  }
}

describe("Mitgliederlöschung – Highlights behalten", () => {
  it("entfernt Mitglied und Beitragspflicht, behält Highlights und historische Namen", () => {
    const season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    const result = applyMemberDeletion(
      season,
      hannes,
      "keep-highlights",
      "2026-03-01T00:00:00.000Z"
    );
    const next = result.season;

    expect(result.deletedHighlightIds).toEqual([]);
    expect(result.affectedHighlightIds).toEqual([1, 2]);
    expect(result.affectedGameDayIds).toEqual([1]);
    expect(result.detachedThrowerCount).toBe(2);
    expect(result.removedSnapshotCount).toBe(1);

    expect(next.members.some((member) => member.id === hannes)).toBe(false);
    expect(
      next.gameDayMembers.some((snapshot) => snapshot.memberId === hannes)
    ).toBe(false);
    expect(next.highlights).toHaveLength(3);

    const single = next.highlights.find((highlight) => highlight.id === 1);
    expect(single?.throwers[0]).toMatchObject({
      memberId: null,
      displayNameSnapshot: "Hannes",
      throwerOrder: 1
    });

    const double = next.highlights.find((highlight) => highlight.id === 2);
    expect(double?.eventType).toBe("double");
    expect(double?.throwers).toHaveLength(2);
    expect(double?.throwers[0]).toMatchObject({
      memberId: null,
      displayNameSnapshot: "Hannes"
    });
    expect(double?.throwers[1]).toMatchObject({
      memberId: maurice,
      displayNameSnapshot: "Maurice"
    });

    const billing = calculateSeasonBilling(next);
    expect(amountFor(billing.memberTotals, hannes)).toBe(0);
    expect(billing.totalCents).toBe(700);
    expect(billing.incomplete).toBe(false);

    // Die Domain-Funktion verändert den Ausgangsstand nicht.
    expect(season.members.some((member) => member.id === hannes)).toBe(true);
    expect(season.highlights).toHaveLength(3);
    expect(season.highlights[0].throwers[0].memberId).toBe(hannes);

    assertReferentiallyConsistent(next);
  });

  it("behält Highlights in Gesamtstatistik, persönlicher Statistik und Spieltagsübersicht", () => {
    const season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");

    const next = deleteMember(season, hannes, "keep-highlights");

    const statistics = calculateHighlightStatistics(next);
    expect(statistics.totalHighlights).toBe(3);
    expect(statistics.singleHighlights).toBe(2);
    expect(statistics.doubleShortlegs).toBe(1);
    expect(statistics.byThrower.some((entry) => entry.memberId === hannes)).toBe(
      false
    );
    expect(countFor(statistics.byThrower, maurice)).toBe(1);
    expect(countFor(statistics.byThrower, nico)).toBe(1);

    const memberStatistics = calculateMemberStatistics(next);
    expect(
      memberStatistics.members.some((row) => row.memberId === hannes)
    ).toBe(false);
    expect(
      memberStatistics.members.find((row) => row.memberId === maurice)?.total
    ).toBe(1);
    expect(
      memberStatistics.members.find((row) => row.memberId === nico)?.total
    ).toBe(1);

    const overview = calculateSeasonOverview(next);
    expect(overview.highlightCount).toBe(3);
    expect(overview.memberCount).toBe(6);
    expect(overview.totalCents).toBe(700);
    expect(overview.gameDays[0].highlightCount).toBe(3);
    expect(overview.members.some((row) => row.memberId === hannes)).toBe(false);
    expect(overview.members.find((row) => row.memberId === maurice)).toMatchObject(
      {
        totalCents: 110,
        highlightCount: 1
      }
    );
  });

  it("behält ein Doppel-Shortleg auch nach Löschung beider Werfer", () => {
    const season = makeDoubleOnlySeason("half_each");
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    let next = deleteMember(season, hannes, "keep-highlights");
    next = deleteMember(next, maurice, "keep-highlights");

    expect(next.highlights).toHaveLength(1);
    const double = next.highlights[0];
    expect(double.eventType).toBe("double");
    expect(double.throwers).toHaveLength(2);
    expect(double.throwers.map((thrower) => thrower.memberId)).toEqual([
      null,
      null
    ]);
    expect(
      double.throwers.map((thrower) => thrower.displayNameSnapshot)
    ).toEqual(["Hannes", "Maurice"]);

    const billing = calculateSeasonBilling(next);
    expect(billing.totalCents).toBe(100);
    expect(billing.incomplete).toBe(false);

    const statistics = calculateHighlightStatistics(next);
    expect(statistics.totalHighlights).toBe(1);
    expect(statistics.doubleShortlegs).toBe(1);
    expect(statistics.byThrower).toEqual([]);

    const overview = calculateSeasonOverview(next);
    expect(overview.highlightCount).toBe(1);
    expect(overview.gameDays[0].highlightCount).toBe(1);
    expect(overview.gameDays[0].totalCents).toBe(100);

    assertReferentiallyConsistent(next);
  });

  it("verhindert die Auswahl des gelöschten Werfers als aktives Mitglied", () => {
    const season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");
    const next = deleteMember(season, hannes, "keep-highlights");

    expect(next.members.some((member) => member.id === hannes)).toBe(false);
    expectDomainError(
      () =>
        addSingleHighlight(next, {
          gameDayId: next.gameDays[0].id,
          category: "shortleg",
          numericValue: 17,
          throwerMemberId: hannes
        }),
      "NOT_FOUND"
    );
  });
});

describe("Mitgliederlöschung – Highlights ebenfalls löschen", () => {
  it("löscht alle betroffenen Einzel- und Doppel-Highlights vollständig", () => {
    const season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");

    const result = applyMemberDeletion(season, hannes, "delete-highlights");
    const next = result.season;

    expect(result.affectedHighlightIds).toEqual([1, 2]);
    expect(result.deletedHighlightIds).toEqual([1, 2]);
    expect(result.detachedThrowerCount).toBe(0);
    expect(result.removedSnapshotCount).toBe(1);

    expect(next.highlights.map((highlight) => highlight.id)).toEqual([3]);
    expect(
      next.highlights.some((highlight) =>
        highlight.throwers.some((thrower) => thrower.memberId === hannes)
      )
    ).toBe(false);
    expect(next.members.some((member) => member.id === hannes)).toBe(false);
    expect(
      next.gameDayMembers.some((snapshot) => snapshot.memberId === hannes)
    ).toBe(false);

    const billing = calculateSeasonBilling(next);
    expect(billing.totalCents).toBe(300);
    expect(amountFor(billing.memberTotals, hannes)).toBe(0);

    const overview = calculateSeasonOverview(next);
    expect(overview.highlightCount).toBe(1);
    expect(overview.gameDays[0].highlightCount).toBe(1);

    assertReferentiallyConsistent(next);
  });

  it("löscht ein Doppel-Shortleg als ganzes Ereignis ohne verwaiste Werfer", () => {
    const season = makeDoubleOnlySeason("exempt_both");
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");

    const result = applyMemberDeletion(season, hannes, "delete-highlights");
    expect(result.season.highlights).toEqual([]);
    expect(calculateSeasonBilling(result.season).totalCents).toBe(0);

    // Auch das spätere Löschen des zweiten Werfers erzeugt keine Reste.
    const next = deleteMember(result.season, maurice, "delete-highlights");
    expect(next.highlights).toEqual([]);
    expect(next.members).toHaveLength(5);
    assertReferentiallyConsistent(next);
  });
});

describe("Vorschau der Mitgliedslöschung", () => {
  it("zeigt für beide Varianten Highlights, Spieltage und Summen korrekt an", () => {
    const season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");

    const keep = previewMemberDeletion(season, hannes, "keep-highlights");
    expect(keep).toMatchObject({
      strategy: "keep-highlights",
      affectedHighlightIds: [1, 2],
      deletedHighlightIds: [],
      affectedGameDayIds: [1],
      beforeTotalCents: 760,
      afterTotalCents: 700,
      totalDeltaCents: -60,
      memberBeforeCents: 60,
      memberAfterCents: 0,
      memberDeltaCents: -60,
      beforeIncomplete: false,
      afterIncomplete: false,
      removedSnapshotCount: 1,
      detachedThrowerCount: 2
    });

    const deleteVariant = previewMemberDeletion(
      season,
      hannes,
      "delete-highlights"
    );
    expect(deleteVariant).toMatchObject({
      strategy: "delete-highlights",
      affectedHighlightIds: [1, 2],
      deletedHighlightIds: [1, 2],
      affectedGameDayIds: [1],
      beforeTotalCents: 760,
      afterTotalCents: 300,
      totalDeltaCents: -460,
      memberBeforeCents: 60,
      memberAfterCents: 0,
      memberDeltaCents: -60,
      beforeIncomplete: false,
      afterIncomplete: false,
      removedSnapshotCount: 1,
      detachedThrowerCount: 0
    });

    expect(
      calculateSeasonBilling(
        deleteMember(season, hannes, "keep-highlights")
      ).totalCents
    ).toBe(keep.afterTotalCents);
    expect(
      calculateSeasonBilling(
        deleteMember(season, hannes, "delete-highlights")
      ).totalCents
    ).toBe(deleteVariant.afterTotalCents);
  });

  it("kennzeichnet unvollständige Summen vor und nach der Löschung", () => {
    let season = makeDeletionSeason();
    season = addSingleHighlight(season, {
      id: 4,
      gameDayId: season.gameDays[0].id,
      category: "highscore",
      numericValue: 200,
      throwerMemberId: memberIdByName(season, "Hannes")
    });
    const hannes = memberIdByName(season, "Hannes");

    const keep = previewMemberDeletion(season, hannes, "keep-highlights");
    expect(keep.beforeIncomplete).toBe(true);
    expect(keep.afterIncomplete).toBe(true);

    const deleteVariant = previewMemberDeletion(
      season,
      hannes,
      "delete-highlights"
    );
    expect(deleteVariant.beforeIncomplete).toBe(true);
    expect(deleteVariant.afterIncomplete).toBe(false);
  });
});

describe("Historische Werfer nach der Löschung", () => {
  it("verliert bei einer Wertänderung keine Werfer oder historischen Namen", () => {
    const season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");
    const next = deleteMember(season, hannes, "keep-highlights");
    const before = next.highlights.find((highlight) => highlight.id === 2);

    const updated = updateHighlightValue(next, 2, 18);
    const after = updated.highlights.find((highlight) => highlight.id === 2);

    expect(updated.highlights).toHaveLength(3);
    expect(after?.eventType).toBe("double");
    expect(after?.throwers).toEqual(before?.throwers);
    expect(after?.throwers[0].memberId).toBeNull();
    expect(after?.throwers[0].displayNameSnapshot).toBe("Hannes");
    expect(after?.numericValue).toBe(18);
    assertReferentiallyConsistent(updated);
  });

  it("behält historische Werfer bei einer Preis-Neuberechnung", () => {
    const season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");
    const next = deleteMember(season, hannes, "keep-highlights");
    const before = next.highlights.find((highlight) => highlight.id === 2);

    const updated = updatePriceRule(
      next,
      3,
      { pricePerPayerCents: 70 },
      "recalculate"
    );
    const after = updated.highlights.find((highlight) => highlight.id === 2);

    expect(updated.highlights).toHaveLength(3);
    expect(after?.throwers).toEqual(before?.throwers);
    expect(after?.throwers[0].memberId).toBeNull();
    expect(after?.throwers[0].displayNameSnapshot).toBe("Hannes");
    assertReferentiallyConsistent(updated);
  });

  it("erhält bei der Löschung auch abweichende historische Snapshot-Namen", () => {
    let season = makeDeletionSeason();
    const hannes = memberIdByName(season, "Hannes");
    season = {
      ...season,
      highlights: season.highlights.map((highlight) =>
        highlight.id === 1
          ? {
              ...highlight,
              throwers: highlight.throwers.map((thrower) => ({
                ...thrower,
                displayNameSnapshot: "Hannes (historisch)"
              }))
            }
          : highlight
      )
    };

    const next = deleteMember(season, hannes, "keep-highlights");
    const single = next.highlights.find((highlight) => highlight.id === 1);

    expect(single?.throwers[0].memberId).toBeNull();
    expect(single?.throwers[0].displayNameSnapshot).toBe("Hannes (historisch)");
  });
});
