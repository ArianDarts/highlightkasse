import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addPriceRule,
  addSingleHighlight,
  calculateGameDayBilling,
  deleteGameDay,
  moveGameDay,
  previewDoubleBillingModeChange,
  previewGameDayDeletion,
  previewHighlightValueChange,
  previewNewHighlightRule,
  setGameDayDoubleBillingMode,
  setPriceRuleActive,
  updateGameDay,
  updateHighlightValue
} from "../index";
import {
  amountFor,
  expectDomainError,
  makeSeason,
  memberIdByName
} from "./fixtures";

describe("Spieltag-Verwaltung (§1, §6)", () => {
  it("verlangt einen Namen und normalisiert optionale Angaben", () => {
    const season = makeSeason({ withGameDay: false });
    expectDomainError(
      () => addGameDay(season, { name: "   " }),
      "INVALID_INPUT"
    );

    const created = addGameDay(season, {
      name: "  Derby  ",
      date: " 2026-09-12 ",
      opponent: "  DC Musterstadt ",
      venueType: "home",
      startTime: " 19:30 ",
      note: "  "
    });

    expect(created.gameDays[0].name).toBe("Derby");
    expect(created.gameDays[0].date).toBe("2026-09-12");
    expect(created.gameDays[0].opponent).toBe("DC Musterstadt");
    expect(created.gameDays[0].venueType).toBe("home");
    expect(created.gameDays[0].startTime).toBe("19:30");
    expect(created.gameDays[0].note).toBeNull();
  });

  it("ändert Stammdaten, ohne Position und Doppel-Shortleg-Option zu berühren", () => {
    let season = makeSeason();
    const gameDayId = season.gameDays[0].id;
    season = setGameDayDoubleBillingMode(season, gameDayId, "half_each");

    const updated = updateGameDay(season, gameDayId, {
      name: "  Neuer Name  ",
      date: "2026-10-01",
      opponent: "  Gegner  ",
      venueType: "away",
      startTime: " 20:00 ",
      note: "  Hinweis  "
    });

    const gameDay = updated.gameDays[0];
    expect(gameDay.name).toBe("Neuer Name");
    expect(gameDay.date).toBe("2026-10-01");
    expect(gameDay.opponent).toBe("Gegner");
    expect(gameDay.venueType).toBe("away");
    expect(gameDay.startTime).toBe("20:00");
    expect(gameDay.note).toBe("Hinweis");
    expect(gameDay.position).toBe(1);
    expect(gameDay.doubleBillingMode).toBe("half_each");
  });

  it("erlaubt das Leeren optionaler Angaben, aber keinen leeren Namen", () => {
    let season = makeSeason();
    const gameDayId = season.gameDays[0].id;
    season = updateGameDay(season, gameDayId, {
      date: "2026-10-01",
      opponent: "Gegner"
    });

    const cleared = updateGameDay(season, gameDayId, {
      date: "",
      opponent: "   "
    });
    expect(cleared.gameDays[0].date).toBeNull();
    expect(cleared.gameDays[0].opponent).toBeNull();

    expectDomainError(
      () => updateGameDay(cleared, gameDayId, { name: " " }),
      "INVALID_INPUT"
    );
  });

  it("verschiebt Spieltage und vergibt Positionen neu", () => {
    let season = makeSeason({ withGameDay: false });
    season = addGameDay(season, { id: 1, name: "Eins" });
    season = addGameDay(season, { id: 2, name: "Zwei" });
    season = addGameDay(season, { id: 3, name: "Drei" });

    const moved = moveGameDay(season, 1, 1);
    expect(moved.gameDays.map((gameDay) => gameDay.id)).toEqual([2, 1, 3]);
    expect(moved.gameDays.map((gameDay) => gameDay.position)).toEqual([
      1, 2, 3
    ]);

    expect(moveGameDay(moved, 2, -1)).toBe(moved);
    expect(moveGameDay(moved, 3, 1)).toBe(moved);
  });

  it("löscht Spieltag, Snapshots und Highlights über die Kaskade", () => {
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

    const deleted = deleteGameDay(season, season.gameDays[0].id);
    expect(deleted.gameDays).toHaveLength(0);
    expect(deleted.gameDayMembers).toHaveLength(0);
    expect(deleted.highlights).toHaveLength(0);
    expect(deleted.members).toHaveLength(season.members.length);
  });
});

describe("Vorschau von Spieltagsänderungen (§6.1, §7)", () => {
  it("zeigt vor dem Löschen Anzahl, Snapshots und Gesamtbetrag", () => {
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

    const preview = previewGameDayDeletion(season, season.gameDays[0].id);
    expect(preview.highlightCount).toBe(1);
    expect(preview.doubleShortlegCount).toBe(1);
    expect(preview.snapshotCount).toBe(season.members.length);
    expect(preview.totalCents).toBe(500);
    expect(preview.hasData).toBe(true);
  });

  it("zeigt die finanzielle Auswirkung einer Doppel-Shortleg-Optionsänderung", () => {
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

    const preview = previewDoubleBillingModeChange(
      season,
      season.gameDays[0].id,
      "half_each"
    );
    expect(preview.doubleShortlegCount).toBe(1);
    expect(preview.beforeTotalCents).toBe(500);
    expect(preview.afterTotalCents).toBe(600);
    expect(preview.totalDeltaCents).toBe(100);

    const hannes = memberIdByName(season, "Hannes");
    const after = setGameDayDoubleBillingMode(
      season,
      season.gameDays[0].id,
      "half_each"
    );
    const billing = calculateGameDayBilling(
      after.gameDays[0],
      after.gameDayMembers,
      after.highlights,
      after.priceRules
    );
    expect(amountFor(billing.memberTotals, hannes)).toBe(50);
  });

  it("zeigt die Preisregel für neue und geänderte Highlights", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });

    const match = previewNewHighlightRule(season, "shortleg", 17);
    expect(match.ruleId).toBe(1);
    expect(match.rule?.pricePerPayerCents).toBe(50);

    const noMatch = previewNewHighlightRule(season, "shortleg", 18);
    expect(noMatch.ruleId).toBeNull();
    expect(noMatch.rule).toBeNull();

    season = addSingleHighlight(season, {
      gameDayId: season.gameDays[0].id,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: memberIdByName(season, "Hannes")
    });
    const eventId = season.highlights[0].id;

    const valueChange = previewHighlightValueChange(season, eventId, 18);
    expect(valueChange.ruleId).toBeNull();

    season = updateHighlightValue(season, eventId, 18);
    expect(season.highlights[0].ruleId).toBeNull();
  });

  it("berücksichtigt inaktive Regeln nicht für neue Highlights", () => {
    let season = makeSeason();
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });
    season = setPriceRuleActive(season, 1, false);

    expect(previewNewHighlightRule(season, "shortleg", 17).ruleId).toBeNull();
  });
});
