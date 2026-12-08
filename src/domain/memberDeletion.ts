import { DomainError } from "./errors";
import { getMemberOrThrow } from "./members";
import type { HighlightEvent, Season } from "./types";

/**
 * Die beiden ausdrücklich wählbaren Varianten der Mitgliedslöschung.
 *
 * - `delete-highlights`: Mitglied und alle Highlights, an denen es als Werfer
 *   beteiligt ist, werden gelöscht.
 * - `keep-highlights`: Das Mitglied wird gelöscht, seine Highlights bleiben
 *   jedoch mit dem historischen Werfernamen erhalten.
 */
export type MemberDeletionStrategy =
  | "delete-highlights"
  | "keep-highlights";

export interface MemberDeletionResult {
  /** Vollständiger, referenziell konsistenter Saisonstand nach der Löschung. */
  season: Season;
  memberId: number;
  strategy: MemberDeletionStrategy;
  /** Highlights, an denen das Mitglied als Werfer beteiligt war. */
  affectedHighlightIds: number[];
  /** Nur bei `delete-highlights` gefüllt. */
  deletedHighlightIds: number[];
  /**
   * Spieltage, deren Snapshot oder Highlights strukturell betroffen sind.
   * Die tatsächliche Beitragsänderung ergibt sich aus der Vorschau.
   */
  affectedGameDayIds: number[];
  /** Anzahl der Werfer, die auf einen historischen Bezug (`null`) gesetzt wurden. */
  detachedThrowerCount: number;
  /** Anzahl der entfernten Beitragspflicht-Snapshots des Mitglieds. */
  removedSnapshotCount: number;
}

function sortedUnique(values: readonly number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

function assertValidStrategy(
  strategy: MemberDeletionStrategy
): void {
  if (
    strategy !== "delete-highlights" &&
    strategy !== "keep-highlights"
  ) {
    throw new DomainError(
      "INVALID_DELETION_STRATEGY",
      "Es gibt genau zwei Löschvarianten: Highlights löschen oder behalten.",
      { strategy }
    );
  }
}

/**
 * Löscht ein Mitglied und liefert den vollständigen neuen Saisonstand.
 *
 * Die Funktion ist bewusst rein und atomar: Entweder der zurückgegebene
 * Saisonstand enthält alle Änderungen gemeinsam, oder es wird ein Fehler
 * geworfen. Die Anwendung speichert das Ergebnis anschließend in einer
 * Transaktion.
 *
 * In beiden Varianten werden die Beitragspflicht-Snapshots des Mitglieds
 * entfernt. Dadurch hat das gelöschte Mitglied keinerlei Beitragspflicht mehr
 * und die verbleibenden Mitglieder werden aus den verbleibenden Daten neu
 * berechnet.
 *
 * Bei `keep-highlights` bleiben alle Highlights erhalten. Betroffene Werfer
 * verlieren nur ihren Mitgliedsbezug (`memberId = null`); der historische
 * Anzeigename bleibt unverändert. Ein Doppel-Shortleg bleibt als ein Ereignis
 * mit beiden Werferpositionen bestehen, auch wenn einer oder beide Werfer
 * gelöscht wurden.
 *
 * Bei `delete-highlights` wird jedes Highlight entfernt, an dem das Mitglied
 * als Werfer beteiligt ist. Ein Doppel-Shortleg wird dabei als ganzes Ereignis
 * gelöscht, damit keine verwaisten oder unvollständigen Ereignisse entstehen.
 */
export function applyMemberDeletion(
  season: Season,
  memberId: number,
  strategy: MemberDeletionStrategy,
  now = new Date().toISOString()
): MemberDeletionResult {
  const member = getMemberOrThrow(season.members, memberId);
  assertValidStrategy(strategy);

  const affectedHighlights = season.highlights.filter((highlight) =>
    highlight.throwers.some((thrower) => thrower.memberId === memberId)
  );
  const affectedHighlightIds = sortedUnique(
    affectedHighlights.map((highlight) => highlight.id)
  );

  const memberSnapshots = season.gameDayMembers.filter(
    (snapshot) => snapshot.memberId === memberId
  );
  const affectedGameDayIds = sortedUnique([
    ...memberSnapshots.map((snapshot) => snapshot.gameDayId),
    ...affectedHighlights.map((highlight) => highlight.gameDayId)
  ]);

  let highlights: HighlightEvent[];
  let deletedHighlightIds: number[];
  let detachedThrowerCount = 0;

  if (strategy === "delete-highlights") {
    const deleted = new Set(affectedHighlightIds);
    highlights = season.highlights.filter(
      (highlight) => !deleted.has(highlight.id)
    );
    deletedHighlightIds = affectedHighlightIds;
  } else {
    highlights = season.highlights.map((highlight) => {
      if (
        !highlight.throwers.some(
          (thrower) => thrower.memberId === memberId
        )
      ) {
        return highlight;
      }

      const throwers = highlight.throwers.map((thrower) => {
        if (thrower.memberId !== memberId) {
          return thrower;
        }
        detachedThrowerCount += 1;
        return {
          ...thrower,
          memberId: null,
          displayNameSnapshot:
            thrower.displayNameSnapshot.trim().length > 0
              ? thrower.displayNameSnapshot
              : member.displayName
        };
      });

      return { ...highlight, throwers, updatedAt: now };
    });
    deletedHighlightIds = [];
  }

  return {
    season: {
      ...season,
      members: season.members.filter(
        (candidate) => candidate.id !== memberId
      ),
      gameDayMembers: season.gameDayMembers.filter(
        (snapshot) => snapshot.memberId !== memberId
      ),
      highlights
    },
    memberId,
    strategy,
    affectedHighlightIds,
    deletedHighlightIds,
    affectedGameDayIds,
    detachedThrowerCount,
    removedSnapshotCount: memberSnapshots.length
  };
}

/**
 * Fassadenfunktion für die Mitgliedslöschung. Sie liefert direkt den neuen
 * Saisonstand; die Metadaten stehen über `applyMemberDeletion` zur Verfügung.
 */
export function deleteMember(
  season: Season,
  memberId: number,
  strategy: MemberDeletionStrategy,
  now = new Date().toISOString()
): Season {
  return applyMemberDeletion(season, memberId, strategy, now).season;
}
