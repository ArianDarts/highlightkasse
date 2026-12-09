import { describe, expect, it } from "vitest";
import { renameTeamProfile } from "../index";
import { expectDomainError, makeSeason } from "./fixtures";

describe("Mannschaft umbenennen", () => {
  it("übernimmt den getrimmten Namen und aktualisiert nur Name und updatedAt", () => {
    const season = makeSeason();
    const originalProfile = season.profile;

    const next = renameTeamProfile(
      season,
      "  DC Neue Mannschaft  ",
      "2026-12-09T12:00:00.000Z"
    );

    expect(next.profile.profileName).toBe("DC Neue Mannschaft");
    expect(next.profile.updatedAt).toBe("2026-12-09T12:00:00.000Z");
    expect(next.profile.id).toBe(originalProfile.id);
    expect(next.profile.seasonLabel).toBe(originalProfile.seasonLabel);
    expect(next.profile.currency).toBe(originalProfile.currency);
    expect(next.profile.defaultDoubleBillingMode).toBe(
      originalProfile.defaultDoubleBillingMode
    );
    expect(next.profile.createdAt).toBe(originalProfile.createdAt);

    // Unveränderliche Fassade: der Ausgangsstand bleibt unberührt.
    expect(season.profile.profileName).toBe("Testmannschaft");
    expect(next.members).toBe(season.members);
    expect(next.gameDays).toBe(season.gameDays);
    expect(next.gameDayMembers).toBe(season.gameDayMembers);
    expect(next.priceRules).toBe(season.priceRules);
    expect(next.highlights).toBe(season.highlights);
  });

  it("lehnt leere oder nur aus Leerzeichen bestehende Namen ab", () => {
    const season = makeSeason();

    expectDomainError(() => renameTeamProfile(season, ""), "INVALID_INPUT");
    expectDomainError(
      () => renameTeamProfile(season, "   "),
      "INVALID_INPUT"
    );
    expect(season.profile.profileName).toBe("Testmannschaft");
  });
});
