import { describe, expect, it } from "vitest";
import {
  DomainError,
  formatEuro,
  parseEuroToCents,
  roundHalfUpCents,
  sumCents
} from "../index";
import { expectDomainError } from "./fixtures";

describe("Geld als Integer-Cent", () => {
  it("parst deutsche Eurobeträge exakt in Cent", () => {
    expect(parseEuroToCents("1.234,56 €")).toBe(123456);
    expect(parseEuroToCents("0,00")).toBe(0);
    expect(parseEuroToCents("0,05")).toBe(5);
    expect(parseEuroToCents("12,5")).toBe(1250);
    expect(parseEuroToCents("12")).toBe(1200);
    expect(parseEuroToCents(" 1.000.000,00 € ")).toBe(100000000);
  });

  it("formatiert Centbeträge im deutschen Format", () => {
    expect(formatEuro(123456)).toBe("1.234,56 €");
    expect(formatEuro(0)).toBe("0,00 €");
    expect(formatEuro(5)).toBe("0,05 €");
    expect(formatEuro(100000000)).toBe("1.000.000,00 €");
  });

  it("rundet jeden halben Betrag auf den nächsten vollen Cent auf", () => {
    expect(roundHalfUpCents(75)).toBe(38);
    expect(roundHalfUpCents(101)).toBe(51);
    expect(roundHalfUpCents(1)).toBe(1);
    expect(roundHalfUpCents(100)).toBe(50);
  });

  it("summiert ausschließlich ganzzahlige Centbeträge", () => {
    expect(sumCents([50, 20, 60])).toBe(130);
    expectDomainError(() => sumCents([50, 1.5]), "INVALID_MONEY");
  });

  it("lehnt ungültige Eingaben ab", () => {
    expectDomainError(() => parseEuroToCents(""), "INVALID_MONEY");
    expectDomainError(() => parseEuroToCents("abc"), "INVALID_MONEY");
    expectDomainError(() => parseEuroToCents("1,234"), "INVALID_MONEY");
    expectDomainError(() => parseEuroToCents("1.23"), "INVALID_MONEY");
    expectDomainError(() => formatEuro(1.5), "INVALID_MONEY");
  });

  it("verwendet keine Fließkommazahlen für Geld", () => {
    const parsed = parseEuroToCents("0,29");
    expect(Number.isInteger(parsed)).toBe(true);
    expect(parsed).toBe(29);
    expect(() => formatEuro(Number.NaN)).toThrow(DomainError);
  });
});
