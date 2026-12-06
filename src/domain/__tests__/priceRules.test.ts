import { describe, expect, it } from "vitest";
import {
  activeRulesMatching,
  assignRuleForNewHighlight,
  createPriceRule,
  reassignHighlightRule,
  validatePriceRuleInput,
  type PriceRule
} from "../index";
import { expectDomainError } from "./fixtures";

function rule(
  id: number,
  category: PriceRule["category"],
  rangeMin: number,
  rangeMax: number,
  pricePerPayerCents: number,
  active = true
): PriceRule {
  return {
    id,
    category,
    rangeMin,
    rangeMax,
    pricePerPayerCents,
    active,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

describe("Preisregeln (§1)", () => {
  it("lehnt sich überschneidende Highscore-Bereiche inklusive Grenzen ab", () => {
    const existing = [rule(1, "highscore", 171, 180, 50)];
    expectDomainError(
      () =>
        validatePriceRuleInput(
          {
            category: "highscore",
            rangeMin: 180,
            rangeMax: 180,
            pricePerPayerCents: 50
          },
          existing
        ),
      "RULE_OVERLAP"
    );
  });

  it("erlaubt benachbarte Highfinish-Bereiche", () => {
    const existing = [rule(1, "highfinish", 100, 119, 20)];
    expect(() =>
      validatePriceRuleInput(
        {
          category: "highfinish",
          rangeMin: 120,
          rangeMax: 129,
          pricePerPayerCents: 30
        },
        existing
      )
    ).not.toThrow();
  });

  it("erlaubt benachbarte Shortleg-Bereiche", () => {
    const existing = [rule(1, "shortleg", 15, 17, 70)];
    expect(() =>
      validatePriceRuleInput(
        {
          category: "shortleg",
          rangeMin: 18,
          rangeMax: 20,
          pricePerPayerCents: 40
        },
        existing
      )
    ).not.toThrow();
  });

  it("erlaubt gleiche Zahlenbereiche in unterschiedlichen Kategorien", () => {
    const existing = [rule(1, "highscore", 171, 180, 50)];
    expect(() =>
      validatePriceRuleInput(
        {
          category: "highfinish",
          rangeMin: 171,
          rangeMax: 180,
          pricePerPayerCents: 50
        },
        existing
      )
    ).not.toThrow();
  });

  it("lehnt Untergrenze größer als Obergrenze ab", () => {
    expectDomainError(
      () =>
        validatePriceRuleInput(
          {
            category: "shortleg",
            rangeMin: 20,
            rangeMax: 15,
            pricePerPayerCents: 50
          },
          []
        ),
      "INVALID_RULE_RANGE"
    );
  });

  it("erlaubt 0 als Grenze und lehnt negative Grenzen ab", () => {
    expect(() =>
      validatePriceRuleInput(
        {
          category: "shortleg",
          rangeMin: 0,
          rangeMax: 0,
          pricePerPayerCents: 0
        },
        []
      )
    ).not.toThrow();

    expectDomainError(
      () =>
        validatePriceRuleInput(
          {
            category: "shortleg",
            rangeMin: -1,
            rangeMax: 5,
            pricePerPayerCents: 50
          },
          []
        ),
      "NEGATIVE_RULE_BOUND"
    );
  });

  it("erlaubt 0,00 € und lehnt negative Preise ab", () => {
    expect(() =>
      validatePriceRuleInput(
        {
          category: "shortleg",
          rangeMin: 15,
          rangeMax: 17,
          pricePerPayerCents: 0
        },
        []
      )
    ).not.toThrow();

    expectDomainError(
      () =>
        validatePriceRuleInput(
          {
            category: "shortleg",
            rangeMin: 15,
            rangeMax: 17,
            pricePerPayerCents: -1
          },
          []
        ),
      "NEGATIVE_PRICE"
    );
  });

  it("prüft Überschneidungen auch gegen inaktive Regeln", () => {
    const existing = [rule(1, "highscore", 171, 180, 50, false)];
    expectDomainError(
      () =>
        validatePriceRuleInput(
          {
            category: "highscore",
            rangeMin: 175,
            rangeMax: 185,
            pricePerPayerCents: 50
          },
          existing
        ),
      "RULE_OVERLAP"
    );
  });

  it("erzwingt keine fachlichen Obergrenzen", () => {
    expect(() =>
      validatePriceRuleInput(
        {
          category: "highscore",
          rangeMin: 200,
          rangeMax: 250,
          pricePerPayerCents: 100
        },
        []
      )
    ).not.toThrow();
  });

  it("nennt die kollidierenden Bereiche in der Fehlermeldung", () => {
    const existing = [rule(1, "highscore", 171, 180, 50)];
    try {
      validatePriceRuleInput(
        {
          category: "highscore",
          rangeMin: 180,
          rangeMax: 180,
          pricePerPayerCents: 50
        },
        existing
      );
      throw new Error("Fehler erwartet");
    } catch (error) {
      expect((error as Error).message).toContain("171–180");
      expect((error as Error).message).toContain("180–180");
    }
  });
});

describe("Preiszuordnung", () => {
  it("liefert null, wenn keine Regel passt", () => {
    expect(assignRuleForNewHighlight("shortleg", 30, [])).toBeNull();
  });

  it("verwendet deaktivierte Regeln nicht für neue Highlights", () => {
    const rules = [rule(1, "shortleg", 15, 17, 50, false)];
    expect(assignRuleForNewHighlight("shortleg", 17, rules)).toBeNull();
  });

  it("wählt bei genau einem aktiven Treffer diese Regel", () => {
    const rules = [
      rule(1, "shortleg", 15, 17, 50),
      rule(2, "shortleg", 18, 20, 20)
    ];
    expect(assignRuleForNewHighlight("shortleg", 18, rules)).toBe(2);
  });

  it("wählt bei mehreren Treffern nicht stillschweigend aus", () => {
    const rules = [
      rule(1, "shortleg", 15, 17, 50),
      rule(2, "shortleg", 16, 20, 20)
    ];
    expectDomainError(
      () => assignRuleForNewHighlight("shortleg", 16, rules),
      "AMBIGUOUS_PRICE_RULE"
    );
  });

  it("behält eine bereits zugeordnete inaktive Regel, solange der Wert passt", () => {
    const rules = [rule(1, "shortleg", 15, 17, 50, false)];
    expect(reassignHighlightRule(1, "shortleg", 17, rules)).toBe(1);
  });

  it("sucht eine aktive Regel, wenn der Wert nicht mehr zur bisherigen Regel passt", () => {
    const rules = [
      rule(1, "shortleg", 15, 17, 50),
      rule(2, "shortleg", 18, 20, 20)
    ];
    expect(reassignHighlightRule(1, "shortleg", 19, rules)).toBe(2);
  });

  it("filtert aktive Treffer nach Kategorie und Wert", () => {
    const rules = [
      rule(1, "shortleg", 15, 17, 50),
      rule(2, "highfinish", 15, 17, 60, false)
    ];
    expect(activeRulesMatching("shortleg", 16, rules).map((r) => r.id)).toEqual([
      1
    ]);
  });

  it("erstellt eine gültige Regel mit Standard-Aktivstatus", () => {
    const created = createPriceRule(
      1,
      {
        category: "highscore",
        rangeMin: 171,
        rangeMax: 180,
        pricePerPayerCents: 50
      },
      []
    );
    expect(created.active).toBe(true);
    expect(created.pricePerPayerCents).toBe(50);
  });
});
