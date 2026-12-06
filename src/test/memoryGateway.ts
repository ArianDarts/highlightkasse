/**
 * In-Memory-`ProfileGateway` für Oberflächen- und Ablauftests.
 *
 * Simuliert die Dateiablage: Saisons werden pro Pfad gespeichert und beim
 * erneuten Öffnen unverändert zurückgeliefert. Damit lassen sich Anlegen,
 * Schließen und erneutes Öffnen ohne Tauri-Laufzeit testen.
 */
import {
  applyRuleDeletion,
  createSeason,
  createTeamProfile,
  deleteGameDay as deleteGameDayDomain,
  type Season
} from "../domain";
import type {
  CreateProfileRequest,
  DeletePriceRuleRequest,
  ProfileGateway,
  ProfileInfo,
  RuleDeletionOutcome
} from "../application/profile";

export class MemoryGateway implements ProfileGateway {
  readonly seasons = new Map<string, Season>();
  openPath: string | null = null;
  readonly createCalls: CreateProfileRequest[] = [];
  readonly openCalls: string[] = [];
  readonly saved: Season[] = [];

  constructor(private readonly appVersion = "0.1.0") {}

  /** Legt eine Saison direkt in der „Ablage“ ab, ohne sie zu öffnen. */
  seed(path: string, season: Season): void {
    this.seasons.set(path, structuredClone(season));
  }

  private info(path: string, season: Season): ProfileInfo {
    return {
      path,
      meta: {
        applicationId: "de.highlightkasse.hkc",
        schemaVersion: 1,
        appVersion: this.appVersion,
        createdAt: season.profile.createdAt
      },
      profileName: season.profile.profileName,
      seasonLabel: season.profile.seasonLabel
    };
  }

  private requireOpen(): { path: string; season: Season } {
    if (!this.openPath) {
      throw { code: "NO_PROFILE_OPEN", message: "Es ist kein Profil geöffnet." };
    }
    const season = this.seasons.get(this.openPath);
    if (!season) {
      throw {
        code: "NOT_FOUND",
        message: `Die Profildatei „${this.openPath}“ wurde nicht gefunden.`
      };
    }
    return { path: this.openPath, season };
  }

  async createProfile(request: CreateProfileRequest): Promise<ProfileInfo> {
    this.createCalls.push(request);
    if (this.seasons.has(request.path) && !request.overwrite) {
      throw {
        code: "PROFILE_ALREADY_EXISTS",
        message: `Die Profildatei „${request.path}“ existiert bereits.`
      };
    }

    const season = createSeason(
      createTeamProfile({
        profileName: request.profileName,
        seasonLabel: request.seasonLabel ?? null,
        defaultDoubleBillingMode: request.defaultDoubleBillingMode
      })
    );
    this.seasons.set(request.path, structuredClone(season));
    this.openPath = request.path;
    return this.info(request.path, season);
  }

  async openProfile(path: string): Promise<ProfileInfo> {
    this.openCalls.push(path);
    if (this.openPath) {
      throw {
        code: "ANOTHER_PROFILE_OPEN",
        message: `Es ist bereits ein anderes Profil geöffnet (${this.openPath}).`
      };
    }
    const season = this.seasons.get(path);
    if (!season) {
      throw {
        code: "NOT_FOUND",
        message: `Die Profildatei „${path}“ wurde nicht gefunden.`
      };
    }
    this.openPath = path;
    return this.info(path, season);
  }

  async switchProfile(path: string): Promise<ProfileInfo> {
    const season = this.seasons.get(path);
    if (!season) {
      throw {
        code: "NOT_FOUND",
        message: `Die Profildatei „${path}“ wurde nicht gefunden.`
      };
    }
    this.openPath = path;
    return this.info(path, season);
  }

  async closeProfile(): Promise<void> {
    this.openPath = null;
  }

  async profileInfo(): Promise<ProfileInfo | null> {
    if (!this.openPath) {
      return null;
    }
    const season = this.seasons.get(this.openPath);
    return season ? this.info(this.openPath, season) : null;
  }

  async loadSeason(): Promise<Season> {
    return structuredClone(this.requireOpen().season);
  }

  async saveSeason(season: Season): Promise<void> {
    const { path } = this.requireOpen();
    const stored = structuredClone(season);
    this.seasons.set(path, stored);
    this.saved.push(stored);
  }

  async deleteGameDay(gameDayId: number): Promise<void> {
    const { path, season } = this.requireOpen();
    this.seasons.set(path, deleteGameDayDomain(season, gameDayId));
  }

  async deletePriceRule(
    request: DeletePriceRuleRequest
  ): Promise<RuleDeletionOutcome> {
    const { path, season } = this.requireOpen();
    const result = applyRuleDeletion(
      season.priceRules,
      season.highlights,
      request.ruleId,
      request.strategy
    );
    this.seasons.set(path, {
      ...season,
      priceRules: result.rules,
      highlights: result.highlights
    });
    return {
      affectedHighlightIds: result.affectedHighlightIds,
      deletedHighlightIds: result.deletedHighlightIds
    };
  }
}
