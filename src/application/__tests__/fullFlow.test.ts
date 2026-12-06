import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  calculateGameDayBilling,
  calculateSeasonBilling,
  calculateSeasonOverview
} from "../../domain";
import { MemoryGateway } from "../../test/memoryGateway";
import { ProfileSession } from "../profile";
import { buildPdfReport, renderPdfBytes } from "../pdf/report";

const PATH = "/tmp/vollstaendiger-ablauf.hkc";

describe("Vollständiger Ablauf über die Anwendungsschicht", () => {
  it(
    "legt Mannschaft, Mitglieder, Regeln, Einzel- und Doppel-Highlight an, exportiert PDFs und öffnet erneut",
    async () => {
      const gateway = new MemoryGateway();
      const session = await ProfileSession.create(gateway, {
        path: PATH,
        profileName: "DC Vollständig",
        seasonLabel: "2026/27"
      });

      let season = await session.update((current) =>
        addMember(current, { displayName: "Alice" })
      );
      season = await session.update((current) =>
        addMember(current, { displayName: "Bob" })
      );
      season = await session.update((current) =>
        addMember(current, { displayName: "Carla" })
      );
      season = await session.update((current) =>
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
        addPriceRule(current, {
          category: "highscore",
          rangeMin: 171,
          rangeMax: 180,
          pricePerPayerCents: 50
        })
      );
      season = await session.update((current) =>
        addGameDay(current, {
          name: "Spieltag 1",
          date: "2026-12-05",
          opponent: "DC Musterstadt",
          venueType: "home"
        })
      );

      const alice = season.members.find(
        (member) => member.displayName === "Alice"
      );
      const bob = season.members.find((member) => member.displayName === "Bob");
      const carla = season.members.find(
        (member) => member.displayName === "Carla"
      );
      expect(alice && bob && carla).toBeTruthy();

      season = await session.update((current) =>
        addSingleHighlight(current, {
          gameDayId: current.gameDays[0].id,
          category: "shortleg",
          numericValue: 17,
          throwerMemberId: alice!.id
        })
      );
      season = await session.update((current) =>
        addDoubleShortleg(current, {
          gameDayId: current.gameDays[0].id,
          numericValue: 20,
          throwerMemberIds: [bob!.id, carla!.id]
        })
      );

      const overview = calculateSeasonOverview(season);
      expect(overview.highlightCount).toBe(2);
      expect(overview.gameDayCount).toBe(1);
      expect(overview.incomplete).toBe(false);
      expect(overview.totalCents).toBe(200);
      // Einzel-Shortleg: Bob und Carla zahlen je 0,50 €.
      // Doppel-Shortleg Option A: Alice zahlt 1,00 €.
      expect(overview.members.map((member) => member.totalCents)).toEqual([
        100, 50, 50
      ]);

      const dayBilling = calculateGameDayBilling(
        season.gameDays[0],
        season.gameDayMembers,
        season.highlights,
        season.priceRules
      );
      expect(dayBilling.eventBillings).toHaveLength(2);
      expect(
        dayBilling.eventBillings.find(
          (event) => event.eventType === "double"
        )?.totalCents
      ).toBe(100);
      expect(dayBilling.totalCents).toBe(200);

      const summaryReport = buildPdfReport(season, "season-summary");
      const summaryBytes = await renderPdfBytes(summaryReport);
      expect(new TextDecoder().decode(summaryBytes.slice(0, 5))).toBe("%PDF-");

      const dayReport = buildPdfReport(season, "game-day", {
        gameDayId: season.gameDays[0].id
      });
      const dayBytes = await renderPdfBytes(dayReport);
      expect(new TextDecoder().decode(dayBytes.slice(0, 5))).toBe("%PDF-");

      // Simulierter Neustart: schließen und dieselbe Datei erneut öffnen.
      await session.close();
      const reopened = await ProfileSession.open(gateway, PATH);
      expect(reopened.season.profile.profileName).toBe("DC Vollständig");
      expect(reopened.season.highlights).toHaveLength(2);
      const reopenedOverview = calculateSeasonOverview(reopened.season);
      expect(reopenedOverview.totalCents).toBe(200);
      expect(reopenedOverview.incomplete).toBe(false);
      expect(
        reopened.season.highlights.find(
          (highlight) => highlight.eventType === "double"
        )?.throwers.map((thrower) => thrower.displayNameSnapshot)
      ).toEqual(["Bob", "Carla"]);

      expect(calculateSeasonBilling(reopened.season).totalCents).toBe(200);
    },
    30000
  );
});
