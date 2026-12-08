import { DomainError } from "./errors";
import {
  assignRuleForNewHighlight,
  assertValidHighlightValue,
  reassignHighlightRule
} from "./priceRules";
import {
  assertThrowerEligible,
  getMemberOrThrow,
  makeThrower
} from "./members";
import { clearRetainedPrice } from "./retention";
import type {
  Category,
  EventType,
  GameDayMember,
  HighlightEvent,
  Member,
  PriceRule,
  Thrower
} from "./types";

export interface HighlightContext {
  members: readonly Member[];
  snapshots: readonly GameDayMember[];
  rules: readonly PriceRule[];
}

/**
 * Prüft die Werferkonfiguration eines Ereignisses.
 * Ein Doppel-Shortleg ist genau ein Ereignis mit genau zwei verschiedenen
 * Werfern; nur Shortlegs dürfen doppelt erfasst werden.
 */
export function validateEventConfiguration(
  category: Category,
  eventType: EventType,
  throwerMemberIds: readonly number[]
): void {
  if (eventType === "double" && category !== "shortleg") {
    throw new DomainError(
      "DOUBLE_REQUIRES_SHORTLEG",
      "Nur Shortlegs dürfen als Doppel-Highlight erfasst werden.",
      { category, eventType }
    );
  }

  const expected = eventType === "single" ? 1 : 2;
  if (throwerMemberIds.length !== expected) {
    throw new DomainError(
      "INVALID_THROWER_COUNT",
      eventType === "single"
        ? "Ein Einzel-Highlight hat genau einen Werfer."
        : "Ein Doppel-Shortleg hat genau zwei Werfer.",
      { eventType, throwerMemberIds }
    );
  }

  if (new Set(throwerMemberIds).size !== throwerMemberIds.length) {
    throw new DomainError(
      "DUPLICATE_THROWER",
      "Derselbe Spieler darf nicht beide Werferpositionen belegen.",
      { throwerMemberIds }
    );
  }
}

function buildThrowers(
  throwerMemberIds: readonly number[],
  context: HighlightContext
): Thrower[] {
  return throwerMemberIds.map((memberId, index) => {
    const member = getMemberOrThrow(context.members, memberId);
    assertThrowerEligible(member);
    return makeThrower(
      member,
      (index + 1) as 1 | 2,
      context.members,
      context.snapshots
    );
  });
}

export interface SingleHighlightInput {
  gameDayId: number;
  category: Category;
  numericValue: number;
  throwerMemberId: number;
}

export function createSingleHighlight(
  id: number,
  input: SingleHighlightInput,
  context: HighlightContext,
  now = new Date().toISOString()
): HighlightEvent {
  assertValidHighlightValue(input.numericValue);
  validateEventConfiguration(input.category, "single", [
    input.throwerMemberId
  ]);

  return {
    id,
    gameDayId: input.gameDayId,
    category: input.category,
    numericValue: input.numericValue,
    ruleId: assignRuleForNewHighlight(
      input.category,
      input.numericValue,
      context.rules
    ),
    eventType: "single",
    throwers: buildThrowers([input.throwerMemberId], context),
    createdAt: now,
    updatedAt: now
  };
}

export interface DoubleShortlegInput {
  gameDayId: number;
  numericValue: number;
  throwerMemberIds: readonly number[];
}

export function createDoubleShortleg(
  id: number,
  input: DoubleShortlegInput,
  context: HighlightContext,
  now = new Date().toISOString()
): HighlightEvent {
  assertValidHighlightValue(input.numericValue);
  validateEventConfiguration(
    "shortleg",
    "double",
    input.throwerMemberIds
  );

  return {
    id,
    gameDayId: input.gameDayId,
    category: "shortleg",
    numericValue: input.numericValue,
    ruleId: assignRuleForNewHighlight(
      "shortleg",
      input.numericValue,
      context.rules
    ),
    eventType: "double",
    throwers: buildThrowers(input.throwerMemberIds, context),
    createdAt: now,
    updatedAt: now
  };
}

/**
 * Ändert den konkreten Wert und ermittelt die Preiszuordnung nach den
 * Neuberechnungsregeln neu. Eine bisher beibehaltene Preiszuordnung wird
 * dabei beendet, weil der Wert nicht mehr zu ihr gehört.
 */
export function updateHighlightValue(
  highlight: HighlightEvent,
  numericValue: number,
  rules: readonly PriceRule[],
  now = new Date().toISOString()
): HighlightEvent {
  assertValidHighlightValue(numericValue);
  const cleared = clearRetainedPrice(highlight);

  return {
    ...cleared,
    numericValue,
    ruleId: reassignHighlightRule(
      cleared.ruleId,
      cleared.category,
      numericValue,
      rules
    ),
    updatedAt: now
  };
}

export function updateHighlightThrowers(
  highlight: HighlightEvent,
  throwerMemberIds: readonly number[],
  context: HighlightContext,
  now = new Date().toISOString()
): HighlightEvent {
  validateEventConfiguration(
    highlight.category,
    highlight.eventType,
    throwerMemberIds
  );

  return {
    ...highlight,
    throwers: buildThrowers(throwerMemberIds, context),
    updatedAt: now
  };
}
