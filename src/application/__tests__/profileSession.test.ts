import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  applyRuleDeletion,
  calculateSeasonBilling,
  createSeason,
  createTeamProfile,
  setGameDayMemberLiability,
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
  failDeletePriceRule = false;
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
    if (this.failDeletePriceRule) {
      throw new Error("Löschen fehlgeschlagen");
    }

    const result = applyRuleDeletion(
      this.season.priceRules,
      this.season.highlights,
      request.ruleId,
      request.strategy
    );
    this.season = {
      ...this.season,
      priceRules: result.rules,
      highlights: result.highlights
    };
    return {
      affectedHighlightIds: result.affectedHighlightIds,
      deletedHighlightIds: result.deletedHighlightIds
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
      {
        highlightId: 1,
        ruleId: null,
        retainedPricePerPayerCents: null,
        retainedRuleId: null,
        retainedRangeMin: null,
        retainedRangeMax: null,
        retainedCategory: null,
        retainedAt: null
      }
    ]);
    expect(next.priceRules).toHaveLength(0);
    expect(next.highlights).toHaveLength(1);
    expect(next.highlights[0].ruleId).toBeNull();
  });

  it("löscht eine Regel und persistiert beibehaltene Preise", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");

    const next = await session.deletePriceRule(1, "keep-prices");

    const request = gateway.deletePriceRuleCalls[0];
    expect(request.strategy).toBe("keep-prices");
    expect(request.reassignments).toHaveLength(1);
    expect(request.reassignments[0]).toMatchObject({
      highlightId: 1,
      ruleId: null,
      retainedPricePerPayerCents: 50,
      retainedRuleId: 1,
      retainedRangeMin: 15,
      retainedRangeMax: 17,
      retainedCategory: "shortleg"
    });
    expect(request.reassignments[0].retainedAt).toEqual(expect.any(String));

    expect(next.priceRules).toHaveLength(0);
    expect(next.highlights).toHaveLength(1);
    expect(next.highlights[0].ruleId).toBeNull();
    expect(next.highlights[0].retainedPricePerPayerCents).toBe(50);
    expect(next.highlights[0].retainedRuleId).toBe(1);
  });

  it("behält bei fehlgeschlagener Regel-Löschung den alten Stand", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const before = session.season;
    gateway.failDeletePriceRule = true;

    await expect(
      session.deletePriceRule(1, "keep-prices")
    ).rejects.toThrow("Löschen fehlgeschlagen");

    expect(session.season).toBe(before);
    expect(gateway.season).toBe(before);
  });

  it("löscht ein Mitglied und behält Highlights samt historischem Namen", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");

    const next = await session.deleteMember(1, "keep-highlights");

    expect(next.members.map((member) => member.id)).toEqual([2]);
    expect(
      next.gameDayMembers.every((snapshot) => snapshot.memberId !== 1)
    ).toBe(true);
    expect(next.highlights).toHaveLength(1);
    expect(next.highlights[0].throwers[0]).toMatchObject({
      memberId: null,
      displayNameSnapshot: "Alice"
    });
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0]).toBe(next);
    expect(session.season).toBe(next);
  });

  it("löscht ein Mitglied samt beteiligter Highlights", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");

    const next = await session.deleteMember(1, "delete-highlights");

    expect(next.members.map((member) => member.id)).toEqual([2]);
    expect(
      next.gameDayMembers.every((snapshot) => snapshot.memberId !== 1)
    ).toBe(true);
    expect(next.highlights).toHaveLength(0);
    expect(gateway.saved).toHaveLength(1);
  });

  it("behält bei fehlgeschlagenem Speichern der Mitgliedslöschung den alten Stand", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const before = session.season;
    gateway.failSave = true;

    await expect(
      session.deleteMember(1, "keep-highlights")
    ).rejects.toThrow("Speichern fehlgeschlagen");

    expect(session.season).toBe(before);
    expect(gateway.season).toBe(before);
    expect(gateway.saved).toHaveLength(0);
  });

  it("speichert die Beitragspflicht eines Spieltag-Snapshots über die ProfileSession", async () => {
    const gateway = new MemoryGateway();
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const bob = session.season.gameDayMembers.find(
      (snapshot) => snapshot.gameDayId === 1 && snapshot.memberId === 2
    );
    expect(bob?.isLiable).toBe(true);
    expect(calculateSeasonBilling(session.season).totalCents).toBe(50);

    const next = await session.update((season) =>
      setGameDayMemberLiability(season, 1, 2, false)
    );

    expect(
      next.gameDayMembers.find(
        (snapshot) => snapshot.gameDayId === 1 && snapshot.memberId === 2
      )?.isLiable
    ).toBe(false);
    expect(calculateSeasonBilling(next).totalCents).toBe(0);
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0]).toBe(next);
    expect(session.season).toBe(next);

    const reloaded = await session.reload();
    expect(
      reloaded.gameDayMembers.find(
        (snapshot) => snapshot.gameDayId === 1 && snapshot.memberId === 2
      )?.isLiable
    ).toBe(false);
    expect(calculateSeasonBilling(reloaded).totalCents).toBe(0);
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
