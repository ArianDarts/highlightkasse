import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addPriceRule,
  addSingleHighlight,
  previewPriceRuleDeletion,
  previewPriceRuleUpdate
} from "../index";
import { amountFor, makeSeason, memberIdByName } from "./fixtures";

function makeTwoDaySeason() {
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
  season = addGameDay(season, { name: "Spieltag 2" });
  season = addSingleHighlight(season, {
    gameDayId: season.gameDays[1].id,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: memberIdByName(season, "Maurice")
  });
  return season;
}

describe("Vorschau von Regeländerungen (§6.1, §7)", () => {
  it("zeigt betroffene Highlights, Spieltage und finanzielle Auswirkung einer Preisänderung", () => {
    const season = makeTwoDaySeason();
    const hannes = memberIdByName(season, "Hannes");
    const maurice = memberIdByName(season, "Maurice");
    const nico = memberIdByName(season, "Nico");

    const preview = previewPriceRuleUpdate(season, 1, {
      pricePerPayerCents: 80
    });

    expect(preview.affectedHighlightIds).toEqual([1, 2]);
    expect(preview.affectedGameDayIds).toEqual([1, 2]);
    expect(preview.before.totalCents).toBe(600);
    expect(preview.after.totalCents).toBe(960);
    expect(preview.totalDeltaCents).toBe(360);
    expect(amountFor(preview.before.memberTotals, hannes)).toBe(50);
    expect(amountFor(preview.after.memberTotals, hannes)).toBe(80);
    expect(amountFor(preview.after.memberTotals, maurice)).toBe(80);
    expect(amountFor(preview.after.memberTotals, nico)).toBe(160);
  });

  it("zeigt bei einer Bereichsänderung auch anschließend unzugeordnete Highlights", () => {
    const season = makeTwoDaySeason();
    const preview = previewPriceRuleUpdate(season, 1, { rangeMax: 16 });

    expect(preview.affectedHighlightIds).toEqual([1, 2]);
    expect(preview.after.totalCents).toBe(0);
    expect(preview.after.incomplete).toBe(true);
    expect(preview.totalDeltaCents).toBe(-600);
  });

  it("zeigt die Auswirkung des Regel-Löschens mit „Highlights behalten“", () => {
    const season = makeTwoDaySeason();
    const preview = previewPriceRuleDeletion(season, 1, "keep-highlights");

    expect(preview.affectedHighlightIds).toEqual([1, 2]);
    expect(preview.before.totalCents).toBe(600);
    expect(preview.after.totalCents).toBe(0);
    expect(preview.after.incomplete).toBe(true);
    expect(preview.after.memberTotals.every((entry) => entry.cents === 0)).toBe(
      true
    );
  });

  it("zeigt die Auswirkung des Regel-Löschens mit „Highlights ebenfalls löschen“", () => {
    const season = makeTwoDaySeason();
    const preview = previewPriceRuleDeletion(
      season,
      1,
      "delete-highlights"
    );

    expect(preview.affectedHighlightIds).toEqual([1, 2]);
    expect(preview.after.totalCents).toBe(0);
    expect(preview.after.incomplete).toBe(false);
    expect(preview.totalDeltaCents).toBe(-600);
  });
});
