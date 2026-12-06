import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  createSeason,
  createTeamProfile,
  type Season
} from "../../domain";
import {
  ProfileSession,
  type CreateProfileRequest,
  type DeletePriceRuleRequest,
  type ProfileGateway,
  type ProfileInfo,
  type RuleDeletionOutcome
} from "../profile";

function makeSeason(): Season {
  let season = createSeason(
    createTeamProfile({
      profileName: "Testmannschaft",
      seasonLabel: "2026/27"
    })
  );
  season = addMember(season, { id: 1, displayName: "Alice" });
  season = addMember(season, { id: 2, displayName: "Bob" });
  season = addGameDay(season, { id: 1, name: "Spieltag 1" });
  season = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 15,
    rangeMax: 17,
    pricePerPayerCents: 50
  });
  season = addSingleHighlight(season, {
    id: 1,
    gameDayId: 1,
    category: "shortleg",
    numericValue: 16,
    throwerMemberId: 1
  });
  return season;
}

function makeInfo(overrides: Partial<ProfileInfo> = {}): ProfileInfo {
  return {
    path: "/tmp/test.hkc",
    meta: {
      applicationId: "de.highlightkasse.hkc",
      schemaVersion: 1,
      appVersion: "0.1.0",
      createdAt: "2026-09-01T10:00:00.000Z"
    },
    profileName: "Testmannschaft",
    seasonLabel: "2026/27",
    ...overrides
  };
}

class MemoryGateway implements ProfileGateway {
  season: Season;
  info: ProfileInfo;
  closed = false;
  failSave = false;
  saved: Season[] = [];
  deleteGameDayCalls: number[] = [];
  deletePriceRuleCalls: DeletePriceRuleRequest[] = [];
  switchCalls: string[] = [];

  constructor(season = makeSeason(), info = makeInfo()) {
    this.season = season;
    this.info = info;
  }

  async createProfile(request: CreateProfileRequest): Promise<ProfileInfo> {
    this.info = makeInfo({
      path: request.path,
      profileName: request.profileName,
      seasonLabel: request.seasonLabel ?? null
    });
    this.season = createSeason(
      createTeamProfile({
        profileName: request.profileName,
        seasonLabel: request.seasonLabel ?? null
      })
    );
    return this.info;
  }

  async openProfile(path: string): Promise<ProfileInfo> {
    this.info = makeInfo({ path });
    return this.info;
  }

  async switchProfile(path: string): Promise<ProfileInfo> {
    this.switchCalls.push(path);
    this.info = makeInfo({ path });
    return this.info;
  }

  async closeProfile(): Promise<void> {
    this.closed = true;
  }

  async profileInfo(): Promise<ProfileInfo | null> {
    return this.info;
  }

  async loadSeason(): Promise<Season> {
    return this.season;
  }

  async saveSeason(season: Season): Promise<void> {
    if (this.failSave) {
      throw new Error("Speichern fehlgeschlagen");
    }
    this.saved.push(season);
    this.season = season;
  }

  async deleteGameDay(gameDayId: number): Promise<void> {
    this.deleteGameDayCalls.push(gameDayId);
    this.season = {
      ...this.season,
      gameDays: this.season.gameDays.filter(
        (gameDay) => gameDay.id !== gameDayId
      ),
      gameDayMembers: this.season.gameDayMembers.filter(
        (snapshot) => snapshot.gameDayId !== gameDayId
      ),
      highlights: this.season.highlights.filter(
        (highlight) => highlight.gameDayId !== gameDayId
      )
    };
  }

  async deletePriceRule(
    request: DeletePriceRuleRequest
  ): Promise<RuleDeletionOutcome> {
    this.deletePriceRuleCalls.push(request);
    const affected = new Set(request.affectedHighlightIds);

    if (request.strategy === "delete-highlights") {
      this.season = {
        ...this.season,
        priceRules: this.season.priceRules.filter(
          (rule) => rule.id !== request.ruleId
        ),
        highlights: this.season.highlights.filter(
          (highlight) => !affected.has(highlight.id)
        )
      };
      return {
        affectedHighlightIds: request.affectedHighlightIds,
        deletedHighlightIds: request.affectedHighlightIds
      };
    }

    const reassignments = new Map(
      request.reassignments.map((entry) => [entry.highlightId, entry.ruleId])
    );
    this.season = {
      ...this.season,
      priceRules: this.season.priceRules.filter(
        (rule) => rule.id !== request.ruleId
      ),
      highlights: this.season.highlights.map((highlight) => {
        if (reassignments.has(highlight.id)) {
          return {
            ...highlight,
            ruleId: reassignments.get(highlight.id) ?? null
          };
        }
        return highlight.ruleId === request.ruleId
          ? { ...highlight, ruleId: null }
          : highlight;
      })
    };
    return {
      affectedHighlightIds: request.affectedHighlightIds,
      deletedHighlightIds: []
    };
  }
}

describe("ProfileSession", () => {
  it("erstellt ein Profil und lädt den leeren Saisonstand", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.create(gateway, {
      path: "/tmp/neu.hkc",
      profileName: "Neu",
      seasonLabel: "2026/27"
    });

    expect(session.info.path).toBe("/tmp/neu.hkc");
    expect(session.season.profile.profileName).toBe("Neu");
    expect(session.season.members).toHaveLength(0);
  });

  it("speichert jede Änderung sofort", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");

    const next = await session.update((season) =>
      addMember(season, { id: 3, displayName: "Carla" })
    );

    expect(next.members).toHaveLength(3);
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0]).toBe(next);
    expect(session.season).toBe(next);
  });

  it("behält den alten Stand, wenn das Speichern fehlschlägt", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const before = session.season;
    gateway.failSave = true;

    await expect(
      session.update((season) =>
        addMember(season, { id: 3, displayName: "Carla" })
      )
    ).rejects.toThrow("Speichern fehlgeschlagen");

    expect(session.season).toBe(before);
    expect(gateway.saved).toHaveLength(0);
  });

  it("löscht einen Spieltag über die Datenbank-Kaskade und lädt neu", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");

    const next = await session.deleteGameDay(1);

    expect(gateway.deleteGameDayCalls).toEqual([1]);
    expect(next.gameDays).toHaveLength(0);
    expect(next.gameDayMembers).toHaveLength(0);
    expect(next.highlights).toHaveLength(0);
  });

  it("löscht eine Regel mit behaltenen Highlights und persistiert die Neuberechnung", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");

    const next = await session.deletePriceRule(1, "keep-highlights");

    expect(gateway.deletePriceRuleCalls).toHaveLength(1);
    expect(gateway.deletePriceRuleCalls[0].affectedHighlightIds).toEqual([1]);
    expect(gateway.deletePriceRuleCalls[0].reassignments).toEqual([
      { highlightId: 1, ruleId: null }
    ]);
    expect(next.priceRules).toHaveLength(0);
    expect(next.highlights).toHaveLength(1);
    expect(next.highlights[0].ruleId).toBeNull();
  });

  it("wechselt und schließt Profile über den Gateway", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");

    await ProfileSession.switchTo(gateway, "/tmp/zweite.hkc");
    expect(gateway.switchCalls).toEqual(["/tmp/zweite.hkc"]);

    await session.close();
    expect(gateway.closed).toBe(true);
  });
});
