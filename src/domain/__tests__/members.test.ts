import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  archiveMember,
  calculateSeasonBilling,
  reactivateMember,
  renameMember
} from "../index";
import {
  amountFor,
  expectDomainError,
  lastHighlight,
  makeSeason,
  memberIdByName,
  STANDARD_MEMBERS
} from "./fixtures";

function snapshotFor(
  season: ReturnType<typeof makeSeason>,
  gameDayId: number,
  memberId: number
) {
  return season.gameDayMembers.find(
    (snapshot) =>
      snapshot.gameDayId === gameDayId && snapshot.memberId === memberId
  );
}

describe("Mitglieder-Snapshots (§5)", () => {
  it("übernimmt beim Anlegen eines Spieltags alle aktiven Mitglieder", () => {
    const season = makeSeason();
    const gameDayId = season.gameDays[0].id;
    const snapshots = season.gameDayMembers.filter(
      (snapshot) => snapshot.gameDayId === gameDayId
    );

    expect(snapshots).toHaveLength(7);
    expect(snapshots.every((snapshot) => snapshot.isLiable)).toBe(true);
    expect(snapshots.map((snapshot) => snapshot.displayNameSnapshot)).toEqual([
      ...STANDARD_MEMBERS
    ]);
  });

  it("nimmt neu angelegte Mitglieder nicht automatisch in bestehende Spieltage auf", () => {
    let season = makeSeason();
    season = addMember(season, { id: 8, displayName: "Später" });

    expect(
      season.gameDayMembers.some((snapshot) => snapshot.memberId === 8)
    ).toBe(false);
  });

  it("erlaubt ein neu angelegtes Mitglied als Werfer auf einem bestehenden Spieltag", () => {
    let season = makeSeason();
    season = addMember(season, { id: 8, displayName: "Später" });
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
      throwerMemberId: 8
    });

    expect(lastHighlight(season).throwers[0].displayNameSnapshot).toBe("Später");
    expect(calculateSeasonBilling(season).totalCents).toBe(7 * 50);
  });

  it("verändert Snapshot-Namen bereits angelegter Spieltage bei Namensänderung nicht", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    const hannesId = memberIdByName(season, "Hannes");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannesId
    });

    season = renameMember(season, hannesId, "Hannes Neu");

    expect(
      snapshotFor(season, season.gameDays[0].id, hannesId)?.displayNameSnapshot
    ).toBe("Hannes");
    expect(lastHighlight(season).throwers[0].displayNameSnapshot).toBe("Hannes");
    expect(season.members.find((member) => member.id === hannesId)?.displayName).toBe(
      "Hannes Neu"
    );

    season = addGameDay(season, { name: "Spieltag 2" });
    expect(
      snapshotFor(season, season.gameDays[1].id, hannesId)?.displayNameSnapshot
    ).toBe("Hannes Neu");
  });

  it("behält archivierte Mitglieder in historischen Spieltagen und Highlights", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    const hannesId = memberIdByName(season, "Hannes");
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: hannesId
    });

    season = archiveMember(season, hannesId, "B");

    expect(season.members.find((member) => member.id === hannesId)?.status).toBe(
      "archived"
    );
    expect(
      snapshotFor(season, season.gameDays[0].id, hannesId)?.isLiable
    ).toBe(true);
    expect(lastHighlight(season).throwers[0].memberId).toBe(hannesId);
  });

  it("erlaubt mehrere Mitglieder mit demselben Namen", () => {
    const season = makeSeason({ members: ["Alex", "Alex"] });
    expect(season.members).toHaveLength(2);
    expect(season.members[0].id).not.toBe(season.members[1].id);
    expect(season.members[0].displayName).toBe("Alex");
  });

  it("kennt keine Anwesenheits- oder has_played-Felder", () => {
    const season = makeSeason();
    const member = season.members[0];
    const snapshot = season.gameDayMembers[0];

    expect("hasPlayed" in member).toBe(false);
    expect("has_played" in member).toBe(false);
    expect("attendance" in member).toBe(false);
    expect("hasPlayed" in snapshot).toBe(false);
    expect("has_played" in snapshot).toBe(false);
  });
});

describe("Archivierung und Reaktivierung (§5)", () => {
  it("setzt bei Option A die Beitragspflicht für alle bestehenden Spieltage", () => {
    let season = makeSeason();
    season = addMember(season, { id: 8, displayName: "Später" });
    const lateId = 8;

    expect(
      snapshotFor(season, season.gameDays[0].id, lateId)
    ).toBeUndefined();

    season = archiveMember(season, lateId, "A");

    expect(
      snapshotFor(season, season.gameDays[0].id, lateId)?.isLiable
    ).toBe(true);

    season = addGameDay(season, { name: "Spieltag 2" });
    expect(
      snapshotFor(season, season.gameDays[1].id, lateId)?.isLiable
    ).toBe(true);
  });

  it("lässt bei Option B bestehende Spieltage unverändert und übernimmt das Mitglied künftig nicht", () => {
    let season = makeSeason();
    for (let day = 2; day <= 5; day += 1) {
      season = addGameDay(season, { name: `Spieltag ${day}` });
    }

    const hannesId = memberIdByName(season, "Hannes");
    season = archiveMember(season, hannesId, "B");
    season = addGameDay(season, { name: "Spieltag 6" });

    for (const gameDay of season.gameDays.slice(0, 5)) {
      expect(snapshotFor(season, gameDay.id, hannesId)?.isLiable).toBe(true);
    }
    expect(
      snapshotFor(season, season.gameDays[5].id, hannesId)
    ).toBeUndefined();
  });

  it("berechnet die zeitbasierte Beitragspflicht bei Option B korrekt", () => {
    let season = makeSeason();
    for (let day = 2; day <= 5; day += 1) {
      season = addGameDay(season, { name: `Spieltag ${day}` });
    }
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });

    const hannesId = memberIdByName(season, "Hannes");
    const mauriceId = memberIdByName(season, "Maurice");

    for (const gameDay of season.gameDays) {
      season = addSingleHighlight(season, {
        gameDayId: gameDay.id,
        category: "shortleg",
        numericValue: 17,
        throwerMemberId: mauriceId
      });
    }

    season = archiveMember(season, hannesId, "B");
    season = addGameDay(season, { name: "Spieltag 6" });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[5].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: mauriceId
    });

    const billing = calculateSeasonBilling(season);
    expect(amountFor(billing.memberTotals, hannesId)).toBe(5 * 50);
    expect(amountFor(billing.memberTotals, mauriceId)).toBe(0);
    expect(
      amountFor(billing.memberTotals, memberIdByName(season, "Nico"))
    ).toBe(6 * 50);
  });

  it("übernimmt ein reaktiviertes Mitglied nur in neuen Spieltagen", () => {
    let season = makeSeason();
    const hannesId = memberIdByName(season, "Hannes");
    season = archiveMember(season, hannesId, "B");
    season = addGameDay(season, { name: "Spieltag 2" });

    expect(
      snapshotFor(season, season.gameDays[1].id, hannesId)
    ).toBeUndefined();

    season = reactivateMember(season, hannesId);
    expect(season.members.find((member) => member.id === hannesId)?.status).toBe(
      "active"
    );
    expect(
      season.members.find((member) => member.id === hannesId)?.archiveOption
    ).toBe("B");
    expect(
      snapshotFor(season, season.gameDays[1].id, hannesId)
    ).toBeUndefined();

    season = addGameDay(season, { name: "Spieltag 3" });
    expect(
      snapshotFor(season, season.gameDays[2].id, hannesId)?.isLiable
    ).toBe(true);
  });

  it("lässt archivierte Mitglieder nicht als Werfer zu", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    const hannesId = memberIdByName(season, "Hannes");
    season = archiveMember(season, hannesId, "B");

    expectDomainError(
      () =>
        addSingleHighlight(season, {
          gameDayId: season.gameDays[0].id,
          category: "shortleg",
          numericValue: 17,
          throwerMemberId: hannesId
        }),
      "THROWER_NOT_ELIGIBLE"
    );
  });
});
