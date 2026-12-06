import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addPriceRule,
  addSingleHighlight,
  calculateSeasonBilling,
  deleteGameDay,
  reorderGameDays,
  setGameDayDoubleBillingMode
} from "../index";
import {
  expectDomainError,
  makeSeason,
  memberIdByName
} from "./fixtures";

describe("Spieltage (§1, §6)", () => {
  it("erlaubt mehrere Spieltage mit demselben Namen", () => {
    let season = makeSeason({ withGameDay: false });
    season = addGameDay(season, { name: "Derby" });
    season = addGameDay(season, { name: "Derby" });
    expect(season.gameDays).toHaveLength(2);
    expect(season.gameDays.every((gameDay) => gameDay.name === "Derby")).toBe(
      true
    );
  });

  it("hat kein Statusfeld „offen“/„abgeschlossen“", () => {
    const season = makeSeason();
    const gameDay = season.gameDays[0];
    expect("status" in gameDay).toBe(false);
    expect("closed" in gameDay).toBe(false);
    expect("completed" in gameDay).toBe(false);
  });

  it("vergibt automatisch fortlaufende Positionen", () => {
    let season = makeSeason({ withGameDay: false });
    season = addGameDay(season, { name: "Eins" });
    season = addGameDay(season, { name: "Zwei" });
    season = addGameDay(season, { name: "Drei" });
    expect(season.gameDays.map((gameDay) => gameDay.position)).toEqual([1, 2, 3]);
  });

  it("lehnt eine bereits vergebene Position ab", () => {
    const season = makeSeason();
    expectDomainError(
      () => addGameDay(season, { name: "Doppelt", position: 1 }),
      "DUPLICATE_POSITION"
    );
  });

  it("erlaubt eine nachträgliche Änderung der Reihenfolge", () => {
    let season = makeSeason({ withGameDay: false });
    season = addGameDay(season, { id: 1, name: "Eins" });
    season = addGameDay(season, { id: 2, name: "Zwei" });
    season = addGameDay(season, { id: 3, name: "Drei" });

    const reordered = reorderGameDays(season, [3, 1, 2]);
    expect(reordered.gameDays.map((gameDay) => gameDay.id)).toEqual([3, 1, 2]);
    expect(reordered.gameDays.map((gameDay) => gameDay.position)).toEqual([
      1, 2, 3
    ]);
  });

  it("hat keinen Einfluss der Reihenfolge auf die Beitragsberechnung", () => {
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
    season = addGameDay(season, { name: "Spieltag 2" });
    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[1].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Maurice")
    });

    const before = calculateSeasonBilling(season).totalCents;
    const reordered = reorderGameDays(season, [
      season.gameDays[1].id,
      season.gameDays[0].id
    ]);
    expect(calculateSeasonBilling(reordered).totalCents).toBe(before);
  });

  it("übernimmt die Doppel-Shortleg-Voreinstellung und aktualisiert sie", () => {
    let season = makeSeason();
    expect(season.gameDays[0].doubleBillingMode).toBe("exempt_both");

    season = addGameDay(season, { name: "Spieltag 2" });
    season = setGameDayDoubleBillingMode(
      season,
      season.gameDays[0].id,
      "half_each"
    );
    expect(season.profile.defaultDoubleBillingMode).toBe("half_each");

    season = addGameDay(season, { name: "Spieltag 3" });
    expect(season.gameDays[2].doubleBillingMode).toBe("half_each");
  });

  it("berechnet Doppel-Shortlegs nach Änderung der Spieltagseinstellung neu", () => {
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

    expect(calculateSeasonBilling(season).totalCents).toBe(500);
    season = setGameDayDoubleBillingMode(
      season,
      season.gameDays[0].id,
      "half_each"
    );
    expect(calculateSeasonBilling(season).totalCents).toBe(600);
  });

  it("löscht Spieltag, Snapshots und Highlights endgültig", () => {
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
    season = addGameDay(season, { id: 2, name: "Spieltag 2" });
    season = addSingleHighlight(season, {
      gameDayId: 2,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Maurice")
    });

    const deleted = deleteGameDay(season, 1);
    expect(deleted.gameDays.map((gameDay) => gameDay.id)).toEqual([2]);
    expect(deleted.gameDays[0].position).toBe(1);
    expect(
      deleted.gameDayMembers.every((snapshot) => snapshot.gameDayId === 2)
    ).toBe(true);
    expect(deleted.highlights.every((highlight) => highlight.gameDayId === 2)).toBe(
      true
    );
  });
});
