import { describe, expect, it } from "vitest";
import { formatGermanDate } from "../format";

describe("Deutsche Datumsanzeige", () => {
  it("formatiert reine Kalenderdaten unabhängig von der Zeitzone", () => {
    // Ein reines Datum darf nicht als UTC-Mitternacht interpretiert werden;
    // sonst erscheint in westlichen Zeitzonen der Vortag.
    expect(formatGermanDate("2026-12-05")).toBe("05.12.2026");
    expect(formatGermanDate("2026-01-01")).toBe("01.01.2026");
  });

  it("formatiert vollständige Zeitstempel weiterhin korrekt", () => {
    expect(formatGermanDate("2026-12-05T12:30:00.000Z")).toBe("05.12.2026");
  });

  it("liefert bei fehlenden oder ungültigen Werten einen Platzhalter", () => {
    expect(formatGermanDate(null)).toBe("—");
    expect(formatGermanDate(undefined)).toBe("—");
    expect(formatGermanDate("")).toBe("—");
    expect(formatGermanDate("kein Datum")).toBe("kein Datum");
  });
});
