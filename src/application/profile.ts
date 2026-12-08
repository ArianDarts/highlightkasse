/**
 * Application Services / Use Cases für portable Profile.
 *
 * Diese Schicht orchestriert Domain-Berechnung und Persistenz. Sie enthält
 * kein SQL und keine React-Abhängigkeit. Jede Änderung wird unmittelbar und
 * transaktional gespeichert; es gibt keinen manuellen Speichern-Schritt.
 */
import {
  applyRuleDeletion,
  deleteMember,
  DomainError,
  type Category,
  type DoubleBillingMode,
  type MemberDeletionStrategy,
  type RuleDeletionStrategy,
  type Season
} from "../domain";

/**
 * Leichtgewichtige Anzeigeinformation der bestehenden Startansicht.
 * Die vollständige Profilinformation liefert `ProfileInfo`.
 */
export interface ActiveProfile {
  name: string;
  seasonLabel: string | null;
}

/** Metadaten aus `AppMeta`. */
export interface ProfileMeta {
  applicationId: string;
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
}

/** Informationen über das aktuell geöffnete Profil. */
export interface ProfileInfo {
  path: string;
  meta: ProfileMeta;
  profileName: string;
  seasonLabel: string | null;
}

export interface CreateProfileRequest {
  path: string;
  profileName: string;
  seasonLabel?: string | null;
  defaultDoubleBillingMode?: DoubleBillingMode;
  /** Nur mit ausdrücklicher Bestätigung darf eine vorhandene Datei ersetzt werden. */
  overwrite?: boolean;
}

/**
 * Neu-Zuordnung eines Highlights nach einer Regel-Löschung.
 *
 * Die optionalen `retained*`-Felder transportieren eine bewusst beibehaltene
 * Preis-Momentaufnahme (`keep-prices`). Bei `keep-highlights` werden sie
 * ausdrücklich auf `null` gesetzt, damit eine zuvor bestehende Beibehaltung
 * zuverlässig beendet wird.
 */
export interface RuleReassignment {
  highlightId: number;
  ruleId: number | null;
  retainedPricePerPayerCents?: number | null;
  retainedRuleId?: number | null;
  retainedRangeMin?: number | null;
  retainedRangeMax?: number | null;
  retainedCategory?: Category | null;
  retainedAt?: string | null;
}

export interface DeletePriceRuleRequest {
  ruleId: number;
  strategy: RuleDeletionStrategy;
  affectedHighlightIds: number[];
  reassignments: RuleReassignment[];
}

export interface RuleDeletionOutcome {
  affectedHighlightIds: number[];
  deletedHighlightIds: number[];
}

/**
 * IPC-Vertrag zur Persistenz. Die produktive Implementierung liegt in
 * `src/persistence`; Tests können eine In-Memory-Implementierung verwenden.
 */
export interface ProfileGateway {
  createProfile(request: CreateProfileRequest): Promise<ProfileInfo>;
  openProfile(path: string): Promise<ProfileInfo>;
  switchProfile(path: string): Promise<ProfileInfo>;
  closeProfile(): Promise<void>;
  profileInfo(): Promise<ProfileInfo | null>;
  loadSeason(): Promise<Season>;
  saveSeason(season: Season): Promise<void>;
  deleteGameDay(gameDayId: number): Promise<void>;
  deletePriceRule(
    request: DeletePriceRuleRequest
  ): Promise<RuleDeletionOutcome>;
}

/**
 * Aktuell geöffnete Sitzung. Es darf immer nur eine Sitzung geöffnet sein;
 * das wird zusätzlich durch den nativen Profilzustand abgesichert.
 */
export class ProfileSession {
  private currentSeason: Season;
  private currentInfo: ProfileInfo;

  private constructor(
    private readonly gateway: ProfileGateway,
    info: ProfileInfo,
    season: Season
  ) {
    this.currentInfo = info;
    this.currentSeason = season;
  }

  static async create(
    gateway: ProfileGateway,
    request: CreateProfileRequest
  ): Promise<ProfileSession> {
    const info = await gateway.createProfile(request);
    return ProfileSession.fromInfo(gateway, info);
  }

  static async open(
    gateway: ProfileGateway,
    path: string
  ): Promise<ProfileSession> {
    const info = await gateway.openProfile(path);
    return ProfileSession.fromInfo(gateway, info);
  }

  static async switchTo(
    gateway: ProfileGateway,
    path: string
  ): Promise<ProfileSession> {
    const info = await gateway.switchProfile(path);
    return ProfileSession.fromInfo(gateway, info);
  }

  private static async fromInfo(
    gateway: ProfileGateway,
    info: ProfileInfo
  ): Promise<ProfileSession> {
    try {
      const season = await gateway.loadSeason();
      return new ProfileSession(gateway, info, season);
    } catch (error) {
      // Kein halb geöffnetes Profil zurücklassen.
      await gateway.closeProfile().catch(() => undefined);
      throw error;
    }
  }

  get info(): ProfileInfo {
    return this.currentInfo;
  }

  get season(): Season {
    return this.currentSeason;
  }

  /**
   * Wendet eine reine Domain-Änderung an und speichert sie sofort.
   * Schlägt das Speichern fehl, bleibt der bisherige Stand erhalten.
   */
  async update(mutator: (season: Season) => Season): Promise<Season> {
    const next = mutator(this.currentSeason);
    await this.gateway.saveSeason(next);
    this.currentSeason = next;
    await this.refreshInfo();
    return next;
  }

  async reload(): Promise<Season> {
    const season = await this.gateway.loadSeason();
    this.currentSeason = season;
    await this.refreshInfo();
    return season;
  }

  /**
   * Profilinformationen sind Anzeige-Metadaten. Ein Fehler beim Nachladen
   * darf einen bereits erfolgreich gespeicherten Saisonstand nicht als
   * Speicherfehler erscheinen lassen.
   */
  private async refreshInfo(): Promise<void> {
    try {
      const info = await this.gateway.profileInfo();
      if (info) {
        this.currentInfo = info;
      }
    } catch {
      // Metadaten bleiben unverändert.
    }
  }

  /**
   * Löscht einen Spieltag endgültig über die Datenbank-Kaskade und lädt den
   * konsistenten Stand anschließend neu.
   */
  async deleteGameDay(gameDayId: number): Promise<Season> {
    await this.gateway.deleteGameDay(gameDayId);
    return this.reload();
  }

  /**
   * Löscht eine Preisregel. Die fachliche Neuberechnung erfolgt in der
   * Domain; die daraus resultierenden Zuordnungen werden zusammen mit der
   * Löschung transaktional persistiert.
   */
  async deletePriceRule(
    ruleId: number,
    strategy: RuleDeletionStrategy
  ): Promise<Season> {
    const ruleExists = this.currentSeason.priceRules.some(
      (rule) => rule.id === ruleId
    );
    if (!ruleExists) {
      throw new DomainError(
        "NOT_FOUND",
        "Die Preisregel wurde nicht gefunden.",
        { ruleId }
      );
    }

    const result = applyRuleDeletion(
      this.currentSeason.priceRules,
      this.currentSeason.highlights,
      ruleId,
      strategy
    );

    const affected = new Set(result.affectedHighlightIds);
    const reassignments: RuleReassignment[] = result.highlights
      .filter((highlight) => affected.has(highlight.id))
      .map((highlight) => ({
        highlightId: highlight.id,
        ruleId: highlight.ruleId,
        retainedPricePerPayerCents:
          highlight.retainedPricePerPayerCents ?? null,
        retainedRuleId: highlight.retainedRuleId ?? null,
        retainedRangeMin: highlight.retainedRangeMin ?? null,
        retainedRangeMax: highlight.retainedRangeMax ?? null,
        retainedCategory: highlight.retainedCategory ?? null,
        retainedAt: highlight.retainedAt ?? null
      }));

    await this.gateway.deletePriceRule({
      ruleId,
      strategy,
      affectedHighlightIds: result.affectedHighlightIds,
      reassignments
    });

    return this.reload();
  }

  /**
   * Löscht ein Mitglied über die Domain-Logik aus WP4. Der vollständige neue
   * Saisonstand wird über den bestehenden, transaktionalen Speicherpfad
   * persistiert. Schlägt das Speichern fehl, bleibt der bisherige Stand
   * unverändert.
   */
  async deleteMember(
    memberId: number,
    strategy: MemberDeletionStrategy
  ): Promise<Season> {
    return this.update((season) =>
      deleteMember(season, memberId, strategy)
    );
  }

  async close(): Promise<void> {
    await this.gateway.closeProfile();
  }
}
