import { expect } from "vitest";
import {
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  createSeason,
  createTeamProfile,
  DomainError,
  type DomainErrorCode,
  type Season
} from "../index";

export const STANDARD_MEMBERS = [
  "Hannes",
  "Maurice",
  "Nico",
  "Eugen",
  "Sven",
  "Markus",
  "Christian"
] as const;

export interface MakeSeasonOptions {
  members?: readonly string[];
  defaultDoubleBillingMode?: "exempt_both" | "half_each";
  withGameDay?: boolean;
}

export function makeSeason(options: MakeSeasonOptions = {}): Season {
  let season = createSeason(
    createTeamProfile({
      profileName: "Testmannschaft",
      seasonLabel: "2026/27",
      defaultDoubleBillingMode:
        options.defaultDoubleBillingMode ?? "exempt_both"
    })
  );

  for (const name of options.members ?? STANDARD_MEMBERS) {
    season = addMember(season, { displayName: name });
  }

  if (options.withGameDay !== false) {
    season = addGameDay(season, {
      name: "Spieltag 1",
      createdAt: "2026-01-01T00:00:00.000Z"
    });
  }

  return season;
}

/**
 * Standardregeln für die Beispiele aus TEST_PLAN §2:
 * 17-Darter = 50 Cent, 20-Darter = 20 Cent, Highfinish = 60 Cent.
 */
export function addStandardRules(season: Season): Season {
  let next = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 15,
    rangeMax: 17,
    pricePerPayerCents: 50
  });
  next = addPriceRule(next, {
    id: 2,
    category: "shortleg",
    rangeMin: 18,
    rangeMax: 20,
    pricePerPayerCents: 20
  });
  next = addPriceRule(next, {
    id: 3,
    category: "highfinish",
    rangeMin: 100,
    rangeMax: 129,
    pricePerPayerCents: 60
  });
  next = addPriceRule(next, {
    id: 4,
    category: "highscore",
    rangeMin: 171,
    rangeMax: 180,
    pricePerPayerCents: 50
  });
  return next;
}

export function addStandardBillingHighlights(season: Season): Season {
  let next = addSingleHighlight(season, {
    gameDayId: season.gameDays[0].id,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: memberIdByName(season, "Hannes")
  });
  next = addSingleHighlight(next, {
    gameDayId: season.gameDays[0].id,
    category: "shortleg",
    numericValue: 20,
    throwerMemberId: memberIdByName(next, "Maurice")
  });
  next = addSingleHighlight(next, {
    gameDayId: season.gameDays[0].id,
    category: "highfinish",
    numericValue: 110,
    throwerMemberId: memberIdByName(next, "Nico")
  });
  return next;
}

export function memberIdByName(season: Season, name: string): number {
  const member = season.members.find(
    (candidate) => candidate.displayName === name
  );
  if (!member) {
    throw new Error(`Mitglied „${name}“ nicht gefunden.`);
  }
  return member.id;
}

export function memberNameById(season: Season, memberId: number): string {
  const member = season.members.find(
    (candidate) => candidate.id === memberId
  );
  if (!member) {
    throw new Error(`Mitglied ${memberId} nicht gefunden.`);
  }
  return member.displayName;
}

export function lastHighlight(season: Season) {
  return season.highlights[season.highlights.length - 1];
}

export function expectDomainError(
  action: () => unknown,
  code: DomainErrorCode
): void {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
    return;
  }
  throw new Error(`Erwartet wurde ein DomainError mit Code „${code}“.`);
}

export function amountFor(
  amounts: readonly { memberId: number; cents: number }[],
  memberId: number
): number {
  return amounts.find((amount) => amount.memberId === memberId)?.cents ?? 0;
}

export function countFor(
  counts: readonly { memberId: number; count: number }[],
  memberId: number
): number {
  return counts.find((entry) => entry.memberId === memberId)?.count ?? 0;
}
