import { roundHalfUpCents } from "./money";
import type {
  Category,
  GameDay,
  GameDayMember,
  HighlightEvent,
  PriceRule,
  Season
} from "./types";

export interface MemberAmount {
  memberId: number;
  cents: number;
}

export interface RuleAmount {
  ruleId: number;
  cents: number;
}

export interface EventBilling {
  eventId: number;
  gameDayId: number;
  category: Category;
  eventType: "single" | "double";
  ruleId: number | null;
  pricePerPayerCents: number | null;
  contributions: MemberAmount[];
  totalCents: number;
  valid: boolean;
}

export interface GameDayBilling {
  gameDayId: number;
  memberTotals: MemberAmount[];
  totalCents: number;
  eventBillings: EventBilling[];
  incomplete: boolean;
  unassignedEventIds: number[];
  byCategory: Record<Category, number>;
  byRule: RuleAmount[];
  highlightCount: number;
}

export interface SeasonBilling {
  gameDays: GameDayBilling[];
  memberTotals: MemberAmount[];
  totalCents: number;
  incomplete: boolean;
  unassignedEventIds: number[];
  /**
   * Mitglieder, deren Saison-Soll wegen unzugeordneter Highlights konkret
   * unvollständig ist. Ein Werfer eines unzugeordneten Einzel-Highlights oder
   * Doppel-Shortlegs mit Option A zahlt unabhängig vom Preis nichts und ist
   * deshalb nicht betroffen.
   */
  incompleteMemberIds: number[];
  byCategory: Record<Category, number>;
  byRule: RuleAmount[];
  highlightCount: number;
}

function emptyCategoryAmounts(): Record<Category, number> {
  return { highscore: 0, highfinish: 0, shortleg: 0 };
}

function resolveRule(
  event: HighlightEvent,
  rules: readonly PriceRule[]
): PriceRule | null {
  if (event.ruleId === null) {
    return null;
  }
  const rule = rules.find((candidate) => candidate.id === event.ruleId) ?? null;
  if (!rule || rule.category !== event.category) {
    return null;
  }
  return rule;
}

function contributionForMember(
  memberId: number,
  event: HighlightEvent,
  gameDay: GameDay,
  pricePerPayerCents: number,
  throwerIds: ReadonlySet<number>
): number {
  if (!throwerIds.has(memberId)) {
    return pricePerPayerCents;
  }

  if (event.eventType === "single") {
    return 0;
  }

  if (gameDay.doubleBillingMode === "exempt_both") {
    return 0;
  }

  return roundHalfUpCents(pricePerPayerCents);
}

/**
 * Beitrag jedes beitragspflichtigen Mitglieds für ein einzelnes Ereignis.
 *
 * Nicht beitragspflichtige Mitglieder zahlen nie etwas. Ein beitragspflichtiger
 * Werfer zahlt bei Einzel-Highlights und Option A nichts, bei Option B die
 * aufgerundete Hälfte.
 */
export function calculateEventBilling(
  event: HighlightEvent,
  gameDay: GameDay,
  snapshots: readonly GameDayMember[],
  rules: readonly PriceRule[]
): EventBilling {
  const liableMembers = snapshots.filter(
    (snapshot) =>
      snapshot.gameDayId === gameDay.id && snapshot.isLiable
  );
  const rule = resolveRule(event, rules);

  if (!rule) {
    return {
      eventId: event.id,
      gameDayId: event.gameDayId,
      category: event.category,
      eventType: event.eventType,
      ruleId: event.ruleId,
      pricePerPayerCents: null,
      contributions: [],
      totalCents: 0,
      valid: false
    };
  }

  const throwerIds = new Set(
    event.throwers.map((thrower) => thrower.memberId)
  );
  const contributions = liableMembers.map((snapshot) => ({
    memberId: snapshot.memberId,
    cents: contributionForMember(
      snapshot.memberId,
      event,
      gameDay,
      rule.pricePerPayerCents,
      throwerIds
    )
  }));

  return {
    eventId: event.id,
    gameDayId: event.gameDayId,
    category: event.category,
    eventType: event.eventType,
    ruleId: rule.id,
    pricePerPayerCents: rule.pricePerPayerCents,
    contributions,
    totalCents: contributions.reduce(
      (total, contribution) => total + contribution.cents,
      0
    ),
    valid: true
  };
}

export function calculateGameDayBilling(
  gameDay: GameDay,
  snapshots: readonly GameDayMember[],
  highlights: readonly HighlightEvent[],
  rules: readonly PriceRule[]
): GameDayBilling {
  const daySnapshots = snapshots.filter(
    (snapshot) => snapshot.gameDayId === gameDay.id
  );
  const memberTotals = new Map<number, number>();
  for (const snapshot of daySnapshots) {
    memberTotals.set(snapshot.memberId, 0);
  }

  const events = highlights.filter(
    (highlight) => highlight.gameDayId === gameDay.id
  );
  const eventBillings = events.map((event) =>
    calculateEventBilling(event, gameDay, daySnapshots, rules)
  );

  const byCategory = emptyCategoryAmounts();
  const byRuleMap = new Map<number, number>();
  const unassignedEventIds: number[] = [];
  let totalCents = 0;

  for (const billing of eventBillings) {
    for (const contribution of billing.contributions) {
      memberTotals.set(
        contribution.memberId,
        (memberTotals.get(contribution.memberId) ?? 0) + contribution.cents
      );
    }

    totalCents += billing.totalCents;

    if (billing.valid && billing.ruleId !== null) {
      byCategory[billing.category] += billing.totalCents;
      byRuleMap.set(
        billing.ruleId,
        (byRuleMap.get(billing.ruleId) ?? 0) + billing.totalCents
      );
    } else {
      unassignedEventIds.push(billing.eventId);
    }
  }

  return {
    gameDayId: gameDay.id,
    memberTotals: [...memberTotals.entries()]
      .map(([memberId, cents]) => ({ memberId, cents }))
      .sort((a, b) => a.memberId - b.memberId),
    totalCents,
    eventBillings,
    incomplete: unassignedEventIds.length > 0,
    unassignedEventIds,
    byCategory,
    byRule: [...byRuleMap.entries()]
      .map(([ruleId, cents]) => ({ ruleId, cents }))
      .sort((a, b) => a.ruleId - b.ruleId),
    highlightCount: events.length
  };
}

/**
 * Ermittelt, welche beitragspflichtigen Mitglieder durch unzugeordnete
 * Highlights eines Spieltags ein unvollständiges Soll haben.
 *
 * Grundlage ist die Beitragslogik aus `contributionForMember`:
 * - Nicht-Werfer zahlen bei jedem gültigen Ereignis einen Betrag > 0.
 * - Werfer eines Einzel-Highlights oder eines Doppel-Shortlegs mit Option A
 *   zahlen unabhängig vom Preis nichts; ihr Soll ist daher vollständig.
 * - Werfer eines Doppel-Shortlegs mit Option B zahlen die Hälfte eines
 *   unbekannten Preises und sind ebenfalls betroffen.
 */
function collectIncompleteMembers(
  season: Season,
  gameDay: GameDay | undefined,
  unassignedEventIds: ReadonlySet<number>,
  target: Set<number>
): void {
  if (!gameDay) {
    return;
  }

  const liableMemberIds = season.gameDayMembers
    .filter(
      (snapshot) =>
        snapshot.gameDayId === gameDay.id && snapshot.isLiable
    )
    .map((snapshot) => snapshot.memberId);

  const throwersAffected =
    gameDay.doubleBillingMode === "half_each";

  for (const event of season.highlights) {
    if (
      event.gameDayId !== gameDay.id ||
      !unassignedEventIds.has(event.id)
    ) {
      continue;
    }
    const throwerIds = new Set(
      event.throwers.map((thrower) => thrower.memberId)
    );
    const affectsThrowers = event.eventType === "double" && throwersAffected;
    for (const memberId of liableMemberIds) {
      if (!throwerIds.has(memberId) || affectsThrowers) {
        target.add(memberId);
      }
    }
  }
}

/**
 * Saison-Soll je Mitglied, Saison-Gesamtbetrag und Aufschlüsselungen.
 * Nicht zuordenbare Highlights erzeugen keinen Beitrag; die betroffenen
 * Summen werden als unvollständig gekennzeichnet.
 */
export function calculateSeasonBilling(season: Season): SeasonBilling {
  const orderedGameDays = [...season.gameDays].sort(
    (a, b) => a.position - b.position
  );
  const gameDays = orderedGameDays.map((gameDay) =>
    calculateGameDayBilling(
      gameDay,
      season.gameDayMembers,
      season.highlights,
      season.priceRules
    )
  );

  const gameDayById = new Map(
    orderedGameDays.map((gameDay) => [gameDay.id, gameDay])
  );

  const memberTotals = new Map<number, number>();
  for (const member of season.members) {
    memberTotals.set(member.id, 0);
  }
  for (const snapshot of season.gameDayMembers) {
    if (!memberTotals.has(snapshot.memberId)) {
      memberTotals.set(snapshot.memberId, 0);
    }
  }

  const byCategory = emptyCategoryAmounts();
  const byRuleMap = new Map<number, number>();
  const unassigned = new Set<number>();
  const incompleteMembers = new Set<number>();
  let totalCents = 0;
  let highlightCount = 0;
  let incomplete = false;

  for (const day of gameDays) {
    for (const entry of day.memberTotals) {
      memberTotals.set(
        entry.memberId,
        (memberTotals.get(entry.memberId) ?? 0) + entry.cents
      );
    }

    totalCents += day.totalCents;
    highlightCount += day.highlightCount;
    incomplete = incomplete || day.incomplete;
    for (const eventId of day.unassignedEventIds) {
      unassigned.add(eventId);
    }

    if (day.unassignedEventIds.length > 0) {
      collectIncompleteMembers(
        season,
        gameDayById.get(day.gameDayId),
        new Set(day.unassignedEventIds),
        incompleteMembers
      );
    }

    for (const category of Object.keys(byCategory) as Category[]) {
      byCategory[category] += day.byCategory[category];
    }

    for (const ruleAmount of day.byRule) {
      byRuleMap.set(
        ruleAmount.ruleId,
        (byRuleMap.get(ruleAmount.ruleId) ?? 0) + ruleAmount.cents
      );
    }
  }

  return {
    gameDays,
    memberTotals: [...memberTotals.entries()]
      .map(([memberId, cents]) => ({ memberId, cents }))
      .sort((a, b) => a.memberId - b.memberId),
    totalCents,
    incomplete,
    unassignedEventIds: [...unassigned].sort((a, b) => a - b),
    incompleteMemberIds: [...incompleteMembers].sort((a, b) => a - b),
    byCategory,
    byRule: [...byRuleMap.entries()]
      .map(([ruleId, cents]) => ({ ruleId, cents }))
      .sort((a, b) => a.ruleId - b.ruleId),
    highlightCount
  };
}
