import { describe, expect, it } from "vitest";
import {
  addMember,
  addPriceRule,
  addSingleHighlight,
  previewMemberArchive,
  updateMember
} from "../index";
import { makeSeason, memberIdByName } from "./fixtures";

describe("Mitgliederverwaltung", () => {
  it("ändert Name und Notiz, ohne Spieltag-Snapshots zu verändern", () => {
    let season = makeSeason();
    const hannesId = memberIdByName(season, "Hannes");
    const beforeSnapshot = season.gameDayMembers.find(
      (snapshot) => snapshot.memberId === hannesId
    );

    season = updateMember(season, hannesId, {
      displayName: "  Hannes Neu  ",
      notes: "  Kapitän  "
    });

    const member = season.members.find((candidate) => candidate.id === hannesId);
    expect(member?.displayName).toBe("Hannes Neu");
    expect(member?.notes).toBe("Kapitän");
    expect(
      season.gameDayMembers.find(
        (snapshot) => snapshot.memberId === hannesId
      )?.displayNameSnapshot
    ).toBe(beforeSnapshot?.displayNameSnapshot);
  });

  it("leert eine Notiz bei leerer Eingabe", () => {
    let season = makeSeason();
    const hannesId = memberIdByName(season, "Hannes");
    season = updateMember(season, hannesId, { notes: "Notiz" });
    season = updateMember(season, hannesId, { notes: "   " });

    expect(
      season.members.find((candidate) => candidate.id === hannesId)?.notes
    ).toBeNull();
  });

  it("zeigt bei Option A die zusätzliche Beitragspflicht eines später angelegten Mitglieds", () => {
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
    season = addMember(season, { id: 8, displayName: "Später" });

    const preview = previewMemberArchive(season, 8, "A");

    expect(preview.affectedGameDayIds).toEqual([1]);
    expect(preview.memberBeforeCents).toBe(0);
    expect(preview.memberAfterCents).toBe(50);
    expect(preview.memberDeltaCents).toBe(50);
    expect(preview.beforeTotalCents).toBe(300);
    expect(preview.afterTotalCents).toBe(350);
    expect(preview.totalDeltaCents).toBe(50);
  });

  it("zeigt bei Option B keine Veränderung bestehender Spieltage", () => {
    const season = makeSeason();
    const hannesId = memberIdByName(season, "Hannes");

    const preview = previewMemberArchive(season, hannesId, "B");

    expect(preview.affectedGameDayIds).toEqual([]);
    expect(preview.memberDeltaCents).toBe(0);
    expect(preview.totalDeltaCents).toBe(0);
  });
});
