import type { Cents } from "./money";

/** Die drei fachlich erlaubten Highlight-Kategorien. */
export type Category = "highscore" | "highfinish" | "shortleg";

export const CATEGORIES: readonly Category[] = [
  "highscore",
  "highfinish",
  "shortleg"
];

export const CATEGORY_LABELS: Record<Category, string> = {
  highscore: "Highscore",
  highfinish: "Highfinish",
  shortleg: "Shortleg"
};

/** Einzel-Highlight oder Doppel-Shortleg. */
export type EventType = "single" | "double";

/**
 * Abrechnungsoption für Doppel-Shortlegs eines Spieltags.
 * - `exempt_both`: beide Werfer vollständig beitragsfrei.
 * - `half_each`: beide Werfer zahlen jeweils die Hälfte (aufgerundet).
 */
export type DoubleBillingMode = "exempt_both" | "half_each";

export type ArchiveOption = "A" | "B";

export type MemberStatus = "active" | "archived";

export type VenueType = "home" | "away";

export interface TeamProfile {
  id: number;
  profileName: string;
  seasonLabel: string | null;
  currency: "EUR";
  /** Voreinstellung für neu angelegte Spieltage. */
  defaultDoubleBillingMode: DoubleBillingMode;
  /** Zeitpunkt der Profilanlage (ISO 8601). */
  createdAt: string;
  /** Zeitpunkt der letzten Profiländerung (ISO 8601). */
  updatedAt: string;
}

export interface Member {
  id: number;
  displayName: string;
  status: MemberStatus;
  /** Historische Angabe der letzten Archivierung; bleibt nach Reaktivierung erhalten. */
  archiveOption: ArchiveOption | null;
  archivedAt: string | null;
  reactivatedAt: string | null;
  createdAt: string;
  notes: string | null;
}

/**
 * Beitragspflichten-Snapshot eines Spieltags.
 * Enthält bewusst keinen Preis und keine Anwesenheitsinformation.
 */
export interface GameDayMember {
  gameDayId: number;
  memberId: number;
  isLiable: boolean;
  displayNameSnapshot: string;
  /** Zeitpunkt der Übernahme in den Spieltag-Snapshot (ISO 8601). */
  createdAt: string;
}

/**
 * Ein Spieltag. Es gibt bewusst kein Statusfeld „offen“/„abgeschlossen“.
 */
export interface GameDay {
  id: number;
  position: number;
  name: string;
  date: string | null;
  opponent: string | null;
  venueType: VenueType | null;
  startTime: string | null;
  note: string | null;
  doubleBillingMode: DoubleBillingMode;
  createdAt: string;
  updatedAt: string;
}

export interface PriceRule {
  id: number;
  category: Category;
  rangeMin: number;
  rangeMax: number;
  pricePerPayerCents: Cents;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Thrower {
  memberId: number;
  throwerOrder: 1 | 2;
  /** Historischer Anzeigename zum Zeitpunkt der Werferauswahl. */
  displayNameSnapshot: string;
}

/**
 * Ein einzelnes Highlight-Ereignis.
 * Speichert bewusst keinen Preis, sondern nur die aktuell zugeordnete Regel.
 */
export interface HighlightEvent {
  id: number;
  gameDayId: number;
  category: Category;
  numericValue: number;
  ruleId: number | null;
  eventType: EventType;
  throwers: Thrower[];
  createdAt: string;
  updatedAt: string;
}

export interface Season {
  profile: TeamProfile;
  members: Member[];
  gameDays: GameDay[];
  gameDayMembers: GameDayMember[];
  priceRules: PriceRule[];
  highlights: HighlightEvent[];
}

export function categoryLabel(category: Category): string {
  return CATEGORY_LABELS[category];
}
