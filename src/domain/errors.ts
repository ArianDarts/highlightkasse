/**
 * Fachliche Fehler der Domain-Schicht.
 *
 * Fehler werden als typisierte `DomainError` geworfen, damit Anwendung und
 * Oberfläche sie unterscheiden und verständlich auf Deutsch anzeigen können.
 */
export type DomainErrorCode =
  | "INVALID_MONEY"
  | "NEGATIVE_AMOUNT"
  | "INVALID_RULE_RANGE"
  | "NEGATIVE_RULE_BOUND"
  | "NEGATIVE_PRICE"
  | "INVALID_PRICE"
  | "RULE_OVERLAP"
  | "AMBIGUOUS_PRICE_RULE"
  | "INVALID_HIGHLIGHT_VALUE"
  | "INVALID_THROWER_COUNT"
  | "DUPLICATE_THROWER"
  | "THROWER_NOT_ELIGIBLE"
  | "DOUBLE_REQUIRES_SHORTLEG"
  | "DUPLICATE_POSITION"
  | "INVALID_ARCHIVE_OPTION"
  | "INVALID_DELETION_STRATEGY"
  | "INVALID_INPUT"
  | "NOT_FOUND";

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: unknown;

  constructor(code: DomainErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.details = details;
  }
}
