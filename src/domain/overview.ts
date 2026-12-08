import { calculateSeasonBilling } from "./billing";
import { calculateHighlightStatistics } from "./statistics";
import type {
  ArchiveOption,
  Category,
  MemberStatus,
  Season,
  VenueType
} from "./types";

export interface SeasonMemberOverviewRow {
  memberId: number;
  displayName: string;
  status: MemberStatus;
  archiveOption: ArchiveOption | null;
  totalCents: number;
  highlightCount: number;
  /** Die Saisonsumme ist unvollständig, weil mindestens ein Highlight keine gültige Preisregel hat. */
  incomplete: boolean;
}

export interface SeasonGameDayOverviewRow {
  gameDayId: number;
  position: number;
  name: string;
  date: string | null;
  opponent: string | null;
  venueType: VenueType | null;
  startTime: string | null;
  totalCents: number;
  highlightCount: number;
  incomplete: boolean;
}

export interface SeasonOverview {
  profileName: string;
  seasonLabel: string | null;
  gameDayCount: number;
  memberCount: number;
  highlightCount: number;
  totalCents: number;
  incomplete: boolean;
  unassignedEventIds: number[];
  unassignedCount: number;
  /** Highlight-Anzahlen je Kategorie. */
  byCategory: Record<Category, number>;
  /** Sollbeträge je Kategorie in Cent. */
  byCategoryAmounts: Record<Category, number>;
  members: SeasonMemberOverviewRow[];
  gameDays: SeasonGameDayOverviewRow[];
}

function memberNameFallback(season: Season): Map<number, string> {
  const names = new Map<number, string>();
  for (const snapshot of season.gameDayMembers) {
    if (!names.has(snapshot.memberId)) {
      names.set(snapshot.memberId, snapshot.displayNameSnapshot);
    }
  }
  for (const event of season.highlights) {
    for (const thrower of event.throwers) {
      if (thrower.memberId === null) {
        continue;
      }
      if (!names.has(thrower.memberId)) {
        names.set(thrower.memberId, thrower.displayNameSnapshot);
      }
    }
  }
  return names;
}

/**
 * Saisonweite Gesamtübersicht.
 *
 * Alle Beträge und Anzahlen stammen aus der zentralen Beitrags- und
 * Statistikberechnung. Die Funktion enthält keine eigene Preislogik.
 */
export function calculateSeasonOverview(season: Season): SeasonOverview {
  const billing = calculateSeasonBilling(season);
  const statistics = calculateHighlightStatistics(season);
  const fallbackNames = memberNameFallback(season);

  const amountByMember = new Map(
    billing.memberTotals.map((entry) => [entry.memberId, entry.cents])
  );
  const countByMember = new Map(
    statistics.byThrower.map((entry) => [entry.memberId, entry.count])
  );
  const incompleteMembers = new Set(billing.incompleteMemberIds);

  const memberIds = new Set<number>([
    ...season.members.map((member) => member.id),
    ...fallbackNames.keys()
  ]);

  const members: SeasonMemberOverviewRow[] = [...memberIds]
    .map((memberId) => {
      const member = season.members.find(
        (candidate) => candidate.id === memberId
      );
      return {
        memberId,
        displayName:
          member?.displayName ??
          fallbackNames.get(memberId) ??
          `Mitglied ${memberId}`,
        status: member?.status ?? "archived",
        archiveOption: member?.archiveOption ?? null,
        totalCents: amountByMember.get(memberId) ?? 0,
        highlightCount: countByMember.get(memberId) ?? 0,
        incomplete: incompleteMembers.has(memberId)
      };
    })
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "active" ? -1 : 1;
      }
      return (
        a.displayName.localeCompare(b.displayName, "de") ||
        a.memberId - b.memberId
      );
    });

  const billingByGameDay = new Map(
    billing.gameDays.map((day) => [day.gameDayId, day])
  );

  const gameDays: SeasonGameDayOverviewRow[] = [...season.gameDays]
    .sort((a, b) => a.position - b.position || a.id - b.id)
    .map((gameDay) => {
      const dayBilling = billingByGameDay.get(gameDay.id);
      return {
        gameDayId: gameDay.id,
        position: gameDay.position,
        name: gameDay.name,
        date: gameDay.date,
        opponent: gameDay.opponent,
        venueType: gameDay.venueType,
        startTime: gameDay.startTime,
        totalCents: dayBilling?.totalCents ?? 0,
        highlightCount: dayBilling?.highlightCount ?? 0,
        incomplete: dayBilling?.incomplete ?? false
      };
    });

  return {
    profileName: season.profile.profileName,
    seasonLabel: season.profile.seasonLabel,
    gameDayCount: season.gameDays.length,
    memberCount: season.members.length,
    highlightCount: statistics.totalHighlights,
    totalCents: billing.totalCents,
    incomplete: billing.incomplete,
    unassignedEventIds: statistics.unassignedEventIds,
    unassignedCount: statistics.unassignedCount,
    byCategory: statistics.byCategory,
    byCategoryAmounts: billing.byCategory,
    members,
    gameDays
  };
}
