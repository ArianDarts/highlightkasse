/**
 * Persistence layer (SQLite-Repositories).
 *
 * Die Oberfläche kennt nur diesen typisierten Gateway. SQL-Strings werden
 * niemals aus React übergeben; die nativen Tauri-Kommandos nehmen
 * ausschließlich strukturierte Anfragen entgegen.
 */
import type {
  CreateProfileRequest,
  DeletePriceRuleRequest,
  ProfileGateway,
  ProfileInfo,
  RuleDeletionOutcome
} from "../application/profile";
import type { Season } from "../domain";

export type InvokeFn = <T>(
  command: string,
  args?: Record<string, unknown>
) => Promise<T>;

/** Baut den Gateway über eine austauschbare Invoke-Funktion. */
export function createTauriProfileGateway(
  invokeFn: InvokeFn
): ProfileGateway {
  return {
    createProfile: (request: CreateProfileRequest): Promise<ProfileInfo> =>
      invokeFn("profile_create", { request }),

    openProfile: (path: string): Promise<ProfileInfo> =>
      invokeFn("profile_open", { request: { path } }),

    switchProfile: (path: string): Promise<ProfileInfo> =>
      invokeFn("profile_switch", { request: { path } }),

    closeProfile: (): Promise<void> => invokeFn("profile_close"),

    profileInfo: (): Promise<ProfileInfo | null> =>
      invokeFn("profile_info"),

    loadSeason: (): Promise<Season> => invokeFn("profile_load_season"),

    saveSeason: (season: Season): Promise<void> =>
      invokeFn("profile_save_season", { request: { season } }),

    deleteGameDay: (gameDayId: number): Promise<void> =>
      invokeFn("game_day_delete", { request: { gameDayId } }),

    deletePriceRule: (
      request: DeletePriceRuleRequest
    ): Promise<RuleDeletionOutcome> =>
      invokeFn("price_rule_delete", { request })
  };
}

/**
 * Produktiver Gateway. Der Import erfolgt verzögert, damit Anwendungstests
 * und der reine Vite-Build keine Tauri-Laufzeit voraussetzen.
 */
export const tauriProfileGateway: ProfileGateway = createTauriProfileGateway(
  async <T>(command: string, args?: Record<string, unknown>): Promise<T> => {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<T>(command, args);
  }
);
