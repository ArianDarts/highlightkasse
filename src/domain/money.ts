import { DomainError } from "./errors";

/**
 * Geldbeträge werden ausschließlich als ganzzahlige Centbeträge geführt.
 * `Cents` ist bewusst nur ein Alias und keine Fließkommazahl.
 */
export type Cents = number;

export function assertIntegerCents(value: number, label = "Betrag"): void {
  if (!Number.isInteger(value)) {
    throw new DomainError(
      "INVALID_MONEY",
      `${label} muss ein ganzzahliger Centbetrag sein.`,
      { value }
    );
  }
}

export function assertNonNegativeCents(value: number, label = "Betrag"): void {
  assertIntegerCents(value, label);
  if (value < 0) {
    throw new DomainError(
      "NEGATIVE_AMOUNT",
      `${label} darf nicht negativ sein.`,
      { value }
    );
  }
}

/**
 * Parst einen deutschen Eurobetrag (z. B. "1.234,56 €") exakt in Cent.
 *
 * Erlaubt sind Punkt-Gruppierungen und ein Komma mit ein oder zwei
 * Nachkommastellen. Es findet keine Fließkomma-Multiplikation statt.
 */
export function parseEuroToCents(input: string): Cents {
  if (typeof input !== "string") {
    throw new DomainError("INVALID_MONEY", "Der Eurobetrag muss Text sein.");
  }

  const cleaned = input.trim().replace(/\s+/g, "").replace(/€/g, "");
  if (cleaned.length === 0) {
    throw new DomainError("INVALID_MONEY", "Der Eurobetrag darf nicht leer sein.");
  }

  const match = /^([+-]?)(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/.exec(
    cleaned
  );
  if (!match) {
    throw new DomainError(
      "INVALID_MONEY",
      `„${input}“ ist kein gültiger deutscher Eurobetrag.`,
      { input }
    );
  }

  const sign = match[1] === "-" ? -1 : 1;
  const euroDigits = match[2].replace(/\./g, "");
  const centDigits = (match[3] ?? "").padEnd(2, "0");

  const euros = Number(euroDigits);
  const cents = Number(centDigits);
  if (!Number.isSafeInteger(euros) || !Number.isSafeInteger(cents)) {
    throw new DomainError(
      "INVALID_MONEY",
      `„${input}“ liegt außerhalb des unterstützten Betragsbereichs.`,
      { input }
    );
  }

  return sign * (euros * 100 + cents);
}

/**
 * Formatiert einen Centbetrag im deutschen Format, z. B. "1.234,56 €".
 */
export function formatEuro(cents: Cents): string {
  assertIntegerCents(cents);

  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const euros = Math.trunc(absolute / 100);
  const rest = absolute % 100;
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return `${sign}${grouped},${String(rest).padStart(2, "0")} €`;
}

/**
 * Rundet einen halben Centbetrag auf den nächsten vollen Cent auf.
 * Es wird ausschließlich mit ganzzahligen Centwerten gerechnet.
 */
export function roundHalfUpCents(cents: Cents): Cents {
  assertNonNegativeCents(cents);

  const half = Math.trunc(cents / 2);
  return cents % 2 === 0 ? half : half + 1;
}

export function sumCents(values: readonly Cents[]): Cents {
  let total = 0;
  for (const value of values) {
    assertIntegerCents(value);
    total += value;
  }
  return total;
}
