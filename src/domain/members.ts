import { DomainError } from "./errors";
import type {
  ArchiveOption,
  GameDayMember,
  Member,
  Thrower
} from "./types";

export interface CreateMemberInput {
  id: number;
  displayName: string;
  createdAt?: string;
  notes?: string | null;
}

export function createMember(
  input: CreateMemberInput,
  now = new Date().toISOString()
): Member {
  const displayName = input.displayName.trim();
  if (displayName.length === 0) {
    throw new DomainError("INVALID_INPUT", "Der Mitgliedsname ist Pflicht.");
  }

  return {
    id: input.id,
    displayName,
    status: "active",
    archiveOption: null,
    archivedAt: null,
    reactivatedAt: null,
    createdAt: input.createdAt ?? now,
    notes: input.notes ?? null
  };
}

export function renameMember(member: Member, displayName: string): Member {
  const trimmed = displayName.trim();
  if (trimmed.length === 0) {
    throw new DomainError("INVALID_INPUT", "Der Mitgliedsname ist Pflicht.");
  }
  return { ...member, displayName: trimmed };
}

export interface MemberDetailsPatch {
  displayName?: string;
  notes?: string | null;
}

/**
 * Ändert die Stammdaten eines Mitglieds. Namensänderungen wirken bewusst nur
 * auf das Mitglied selbst; Spieltag-Snapshots und Werfer-Snapshots bleiben
 * unverändert.
 */
export function updateMemberDetails(
  member: Member,
  patch: MemberDetailsPatch
): Member {
  const next = { ...member };

  if (patch.displayName !== undefined) {
    const trimmed = patch.displayName.trim();
    if (trimmed.length === 0) {
      throw new DomainError("INVALID_INPUT", "Der Mitgliedsname ist Pflicht.");
    }
    next.displayName = trimmed;
  }

  if (patch.notes !== undefined) {
    const trimmed = patch.notes === null ? "" : patch.notes.trim();
    next.notes = trimmed.length === 0 ? null : trimmed;
  }

  return next;
}

export function archiveMember(
  member: Member,
  option: ArchiveOption,
  archivedAt: string
): Member {
  if (option !== "A" && option !== "B") {
    throw new DomainError(
      "INVALID_ARCHIVE_OPTION",
      "Es gibt genau zwei Austrittsoptionen: A oder B.",
      { option }
    );
  }

  return {
    ...member,
    status: "archived",
    archiveOption: option,
    archivedAt
  };
}

export function reactivateMember(
  member: Member,
  reactivatedAt: string
): Member {
  return {
    ...member,
    status: "active",
    reactivatedAt
  };
}

export function isThrowerEligible(member: Member): boolean {
  return member.status === "active";
}

export function getMemberOrThrow(
  members: readonly Member[],
  memberId: number
): Member {
  const member = members.find((candidate) => candidate.id === memberId);
  if (!member) {
    throw new DomainError("NOT_FOUND", "Das Mitglied wurde nicht gefunden.", {
      memberId
    });
  }
  return member;
}

export function assertThrowerEligible(member: Member): void {
  if (!isThrowerEligible(member)) {
    throw new DomainError(
      "THROWER_NOT_ELIGIBLE",
      "Archivierte Mitglieder können nicht als Werfer ausgewählt werden.",
      { memberId: member.id }
    );
  }
}

/**
 * Beim Anlegen eines Spieltags werden aktive Mitglieder sowie archivierte
 * Mitglieder mit Austrittsoption A mit `isLiable = true` übernommen.
 * Archivierte Mitglieder mit Option B werden nicht übernommen.
 */
export function buildGameDaySnapshot(
  gameDayId: number,
  members: readonly Member[],
  createdAt = new Date().toISOString()
): GameDayMember[] {
  return members
    .filter(
      (member) =>
        member.status === "active" ||
        (member.status === "archived" && member.archiveOption === "A")
    )
    .map((member) => ({
      gameDayId,
      memberId: member.id,
      isLiable: true,
      displayNameSnapshot: member.displayName,
      createdAt
    }));
}

/**
 * Archivierung mit Austrittsoption A setzt die Beitragspflicht für alle
 * bereits angelegten Spieltage auf `true` – auch wenn das Mitglied dort
 * ursprünglich nicht im Snapshot enthalten war.
 *
 * Austrittsoption B lässt bestehende Spieltage vollständig unverändert.
 */
export function applyArchiveToSnapshots(
  snapshots: readonly GameDayMember[],
  member: Member,
  option: ArchiveOption,
  gameDayIds: readonly number[],
  createdAt = new Date().toISOString()
): GameDayMember[] {
  if (option === "B") {
    return [...snapshots];
  }
  if (option !== "A") {
    throw new DomainError(
      "INVALID_ARCHIVE_OPTION",
      "Es gibt genau zwei Austrittsoptionen: A oder B.",
      { option }
    );
  }

  const result = snapshots.map((snapshot) =>
    snapshot.memberId === member.id ? { ...snapshot, isLiable: true } : snapshot
  );

  const existingGameDays = new Set(
    result
      .filter((snapshot) => snapshot.memberId === member.id)
      .map((snapshot) => snapshot.gameDayId)
  );

  for (const gameDayId of gameDayIds) {
    if (!existingGameDays.has(gameDayId)) {
      result.push({
        gameDayId,
        memberId: member.id,
        isLiable: true,
        displayNameSnapshot: member.displayName,
        createdAt
      });
    }
  }

  return result;
}

/**
 * Ermittelt den historischen Werfernamen: Snapshot-Name, falls das Mitglied
 * im Spieltag-Snapshot enthalten ist, sonst der aktuelle Name zum Zeitpunkt
 * der Werferauswahl.
 */
export function resolveThrowerName(
  memberId: number,
  members: readonly Member[],
  snapshots: readonly GameDayMember[]
): string {
  const snapshot = snapshots.find(
    (candidate) => candidate.memberId === memberId
  );
  if (snapshot) {
    return snapshot.displayNameSnapshot;
  }
  return getMemberOrThrow(members, memberId).displayName;
}

export function makeThrower(
  member: Member,
  throwerOrder: 1 | 2,
  members: readonly Member[],
  snapshots: readonly GameDayMember[]
): Thrower {
  assertThrowerEligible(member);
  return {
    memberId: member.id,
    throwerOrder,
    displayNameSnapshot: resolveThrowerName(member.id, members, snapshots)
  };
}
