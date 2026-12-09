import { useRef, useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  createSeason,
  createTeamProfile,
  deletePriceRule as deletePriceRuleDomain,
  type RuleDeletionStrategy,
  type Season
} from "../../domain";
import { PriceListPage } from "./PriceListPage";

function baseSeason(): Season {
  let season = createSeason(
    createTeamProfile({
      profileName: "Testmannschaft",
      seasonLabel: "2026/27"
    })
  );
  season = addMember(season, { id: 1, displayName: "Alice" });
  season = addMember(season, { id: 2, displayName: "Bob" });
  season = addGameDay(season, { id: 1, name: "Spieltag 1" });
  season = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 15,
    rangeMax: 17,
    pricePerPayerCents: 50
  });
  season = addPriceRule(season, {
    id: 2,
    category: "highscore",
    rangeMin: 171,
    rangeMax: 180,
    pricePerPayerCents: 50
  });
  season = addSingleHighlight(season, {
    id: 1,
    gameDayId: 1,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: 1
  });
  return season;
}

function activationSeason(): Season {
  let season = createSeason(
    createTeamProfile({
      profileName: "Testmannschaft",
      seasonLabel: "2026/27"
    })
  );
  season = addMember(season, { id: 1, displayName: "Alice" });
  season = addMember(season, { id: 2, displayName: "Bob" });
  season = addGameDay(season, { id: 1, name: "Spieltag 1" });
  season = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 15,
    rangeMax: 17,
    pricePerPayerCents: 50,
    active: false
  });
  season = addSingleHighlight(season, {
    id: 1,
    gameDayId: 1,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: 1
  });
  return season;
}

function Harness({
  initial,
  onSeason
}: {
  initial: Season;
  onSeason?: (season: Season) => void;
}) {
  const seasonRef = useRef(initial);
  const [season, setSeason] = useState(initial);

  const commit = (next: Season) => {
    seasonRef.current = next;
    setSeason(next);
    onSeason?.(next);
    return next;
  };

  const applyUpdate = async (mutator: (current: Season) => Season) => {
    return commit(mutator(seasonRef.current));
  };

  const deletePriceRule = async (
    ruleId: number,
    strategy: RuleDeletionStrategy
  ) => {
    return commit(deletePriceRuleDomain(seasonRef.current, ruleId, strategy));
  };

  return (
    <PriceListPage
      season={season}
      applyUpdate={applyUpdate}
      deletePriceRule={deletePriceRule}
    />
  );
}

describe("Preislisten-Seite", () => {
  it("zeigt Regeln der gewählten Kategorie und wechselt die Kategorie", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    expect(screen.getByText("171–180")).toBeInTheDocument();
    expect(screen.queryByText("15–17")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));

    expect(screen.getByText("15–17")).toBeInTheDocument();
    expect(screen.queryByText("171–180")).not.toBeInTheDocument();
  });

  it("behält die Tabellenstruktur der Bereichszelle bei", () => {
    render(<Harness initial={baseSeason()} />);

    const rangeText = screen.getByText("171–180");
    const cell = rangeText.closest("td");
    expect(cell).not.toBeNull();
    expect(cell?.tagName).toBe("TD");
    expect(cell?.classList.contains("table-primary")).toBe(false);
    expect(rangeText).toHaveClass("table-primary");
    expect(rangeText.tagName).toBe("SPAN");

    // Alle übrigen Zellen der Zeile bleiben reguläre Tabellenzellen.
    const row = cell?.closest("tr");
    expect(row).not.toBeNull();
    const cells = Array.from(row!.children);
    expect(cells).toHaveLength(4);
    expect(cells.every((child) => child.tagName === "TD")).toBe(true);
    expect(screen.getByText("0,50 €").closest("td")).not.toBeNull();

    // Die Korrektur betrifft ausschließlich das innere Element; keine
    // Tabellenzelle trägt direkt die Klasse `table-primary`.
    expect(document.querySelectorAll("td.table-primary")).toHaveLength(0);
  });

  it("legt eine Regel mit deutschem Eurobetrag an", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(screen.getByRole("button", { name: "Regel hinzufügen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Regel hinzufügen: Shortleg"
    });

    await user.type(within(dialog).getByLabelText(/Bereich von/), "18");
    await user.type(within(dialog).getByLabelText(/Bereich bis/), "20");
    await user.type(
      within(dialog).getByLabelText(/Preis pro beitragspflichtigem Mitglied/),
      "0,70"
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Regel hinzufügen" })
    );

    expect(await screen.findByText("18–20")).toBeInTheDocument();
    expect(screen.getByText("0,70 €")).toBeInTheDocument();
  });

  it("lehnt eine überschneidende Regel ab und nennt die Kollision", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(screen.getByRole("button", { name: "Regel hinzufügen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Regel hinzufügen: Shortleg"
    });

    await user.type(within(dialog).getByLabelText(/Bereich von/), "17");
    await user.type(within(dialog).getByLabelText(/Bereich bis/), "20");
    await user.type(
      within(dialog).getByLabelText(/Preis pro beitragspflichtigem Mitglied/),
      "0,70"
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Regel hinzufügen" })
    );

    expect(await screen.findByText(/überschneidet sich mit/)).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Regel hinzufügen: Shortleg" })
    ).toBeInTheDocument();
  });

  it("zeigt bei einer Preisänderung die Auswirkung und speichert nach Bestätigung", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", {
        name: "Regel Shortleg 15–17 bearbeiten"
      })
    );
    const formDialog = screen.getByRole("dialog", {
      name: "Regel bearbeiten: Shortleg"
    });

    const priceInput = within(formDialog).getByLabelText(
      /Preis pro beitragspflichtigem Mitglied/
    );
    await user.clear(priceInput);
    await user.type(priceInput, "0,80");
    await user.click(
      within(formDialog).getByRole("button", {
        name: "Änderungen speichern"
      })
    );

    const previewDialog = await screen.findByRole("dialog", {
      name: "Auswirkung der Preisänderung"
    });
    expect(
      within(previewDialog).getByText("Betroffene Highlights")
    ).toBeInTheDocument();
    expect(within(previewDialog).getByText("1")).toBeInTheDocument();
    expect(within(previewDialog).getByText("Spieltag 1")).toBeInTheDocument();
    expect(
      within(previewDialog).getAllByText("0,50 € → 0,80 €").length
    ).toBeGreaterThan(0);
    expect(within(previewDialog).getByText(/\+0,30 €/)).toBeInTheDocument();
    expect(
      within(previewDialog).getByRole("radio", {
        name: /Bisherige Preise beibehalten/
      })
    ).toBeInTheDocument();

    await user.click(
      within(previewDialog).getByRole("button", {
        name: "Änderung bestätigen"
      })
    );

    expect(await screen.findByText("0,80 €")).toBeInTheDocument();
    expect(saved[saved.length - 1]?.highlights[0].ruleId).toBe(1);
    expect(
      saved[saved.length - 1]?.highlights[0].retainedPricePerPayerCents
    ).toBeNull();
  });

  it("speichert eine Änderung ohne betroffene Highlights direkt", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Highscore" }));
    await user.click(
      screen.getByRole("button", {
        name: "Regel Highscore 171–180 bearbeiten"
      })
    );
    const formDialog = screen.getByRole("dialog", {
      name: "Regel bearbeiten: Highscore"
    });

    const priceInput = within(formDialog).getByLabelText(
      /Preis pro beitragspflichtigem Mitglied/
    );
    await user.clear(priceInput);
    await user.type(priceInput, "0,60");
    await user.click(
      within(formDialog).getByRole("button", {
        name: "Änderungen speichern"
      })
    );

    expect(await screen.findByText("0,60 €")).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", {
        name: "Auswirkung der Preisänderung"
      })
    ).not.toBeInTheDocument();
    expect(saved).toHaveLength(1);
    expect(saved[0].priceRules[1].pricePerPayerCents).toBe(60);
    expect(saved[0].highlights[0].ruleId).toBe(1);
    expect(
      saved[0].highlights[0].retainedPricePerPayerCents
    ).toBeUndefined();
  });

  it("behält nach Auswahl die bisherigen Preise bei einer Preisänderung", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", {
        name: "Regel Shortleg 15–17 bearbeiten"
      })
    );
    const formDialog = screen.getByRole("dialog", {
      name: "Regel bearbeiten: Shortleg"
    });

    const priceInput = within(formDialog).getByLabelText(
      /Preis pro beitragspflichtigem Mitglied/
    );
    await user.clear(priceInput);
    await user.type(priceInput, "0,80");
    await user.click(
      within(formDialog).getByRole("button", {
        name: "Änderungen speichern"
      })
    );

    const previewDialog = await screen.findByRole("dialog", {
      name: "Auswirkung der Preisänderung"
    });
    await user.click(
      within(previewDialog).getByRole("radio", {
        name: /Bisherige Preise beibehalten/
      })
    );

    expect(
      within(previewDialog).getByText("0,50 € bleibt")
    ).toBeInTheDocument();
    expect(within(previewDialog).getByText(/\(0,00 €\)/)).toBeInTheDocument();

    await user.click(
      within(previewDialog).getByRole("button", {
        name: "Änderung bestätigen"
      })
    );

    expect(await screen.findByText("0,80 €")).toBeInTheDocument();
    const applied = saved[saved.length - 1]!;
    expect(applied.priceRules[0].pricePerPayerCents).toBe(80);
    expect(applied.highlights[0].ruleId).toBe(1);
    expect(applied.highlights[0].retainedPricePerPayerCents).toBe(50);
    expect(applied.highlights[0].retainedRuleId).toBe(1);
  });

  it("deaktiviert eine Regel ohne betroffene Highlights direkt", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 deaktivieren" })
    );

    expect(
      screen.queryByRole("dialog", { name: "Auswirkung der Deaktivierung" })
    ).not.toBeInTheDocument();
    expect(await screen.findByText("inaktiv")).toBeInTheDocument();
    expect(saved[saved.length - 1]?.priceRules[0].active).toBe(false);
  });

  it("aktiviert eine Regel nur nach Bestätigung und berechnet Highlights neu", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(
      <Harness
        initial={activationSeason()}
        onSeason={(next) => saved.push(next)}
      />
    );

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 aktivieren" })
    );

    const previewDialog = await screen.findByRole("dialog", {
      name: "Auswirkung der Aktivierung"
    });
    expect(
      within(previewDialog).getByText("Betroffene Highlights")
    ).toBeInTheDocument();
    expect(within(previewDialog).getByText("1")).toBeInTheDocument();
    expect(
      within(previewDialog).getByText("kein Preis → 0,50 €")
    ).toBeInTheDocument();
    expect(
      within(previewDialog).getByRole("radio", {
        name: /Alle Highlights aktualisieren/
      })
    ).toBeChecked();
    expect(
      within(previewDialog).getByRole("radio", {
        name: /Bisherige Preise beibehalten/
      })
    ).toBeInTheDocument();

    await user.click(
      within(previewDialog).getByRole("button", {
        name: "Änderung bestätigen"
      })
    );

    expect(await screen.findByText("aktiv")).toBeInTheDocument();
    expect(saved[saved.length - 1]?.priceRules[0].active).toBe(true);
    expect(saved[saved.length - 1]?.highlights[0].ruleId).toBe(1);
    expect(
      screen.queryByText(/keiner gültigen Preisregel zugeordnet/)
    ).not.toBeInTheDocument();
  });

  it("löscht eine Regel und bewertet die betroffenen Highlights neu", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 löschen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Preisregel löschen: Shortleg 15–17"
    });

    expect(
      within(dialog).getByRole("radio", { name: /Highlights löschen/ })
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("radio", { name: /Highlights neu bewerten/ })
    ).toBeChecked();
    expect(
      within(dialog).getByRole("radio", {
        name: /Bisherige Preise beibehalten/
      })
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("0,50 € → kein Preis")
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Regel löschen" })
    );

    expect(
      await screen.findByText(/1 Highlight ist keiner gültigen Preisregel/)
    ).toBeInTheDocument();
    expect(screen.queryByText("15–17")).not.toBeInTheDocument();
    expect(saved[saved.length - 1]?.highlights[0].ruleId).toBeNull();
    expect(saved[saved.length - 1]?.highlights[0].retainedPricePerPayerCents).toBeNull();
  });

  it("löscht eine Regel samt betroffenen Highlights", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 löschen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Preisregel löschen: Shortleg 15–17"
    });

    await user.click(
      within(dialog).getByRole("radio", { name: /Highlights löschen/ })
    );
    expect(
      within(dialog).getByText("Highlight wird gelöscht")
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Regel löschen" })
    );

    expect(screen.queryByText("15–17")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/keiner gültigen Preisregel zugeordnet/)
    ).not.toBeInTheDocument();
    expect(saved[saved.length - 1]?.highlights).toHaveLength(0);
  });

  it("behält beim Löschen die bisherigen Preise", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 löschen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Preisregel löschen: Shortleg 15–17"
    });

    await user.click(
      within(dialog).getByRole("radio", {
        name: /Bisherige Preise beibehalten/
      })
    );

    expect(within(dialog).getByText("0,50 € bleibt")).toBeInTheDocument();
    expect(within(dialog).getByText(/\(0,00 €\)/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/vorübergehende Momentaufnahme/)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/spätere vollständige Neuberechnung/)
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Regel löschen" })
    );

    expect(screen.queryByText("15–17")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/keiner gültigen Preisregel zugeordnet/)
    ).not.toBeInTheDocument();
    const applied = saved[saved.length - 1]!;
    expect(applied.highlights).toHaveLength(1);
    expect(applied.highlights[0].ruleId).toBeNull();
    expect(applied.highlights[0].retainedPricePerPayerCents).toBe(50);
    expect(applied.highlights[0].retainedRuleId).toBe(1);
  });

  it("bietet beim Löschen ohne betroffene Highlights alle Varianten an", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(<Harness initial={baseSeason()} onSeason={(next) => saved.push(next)} />);

    await user.click(screen.getByRole("tab", { name: "Highscore" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Highscore 171–180 löschen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Preisregel löschen: Highscore 171–180"
    });

    expect(
      within(dialog).getByText(/keinen vorhandenen Highlights zugeordnet/)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("radio", { name: /Highlights löschen/ })
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("radio", { name: /Highlights neu bewerten/ })
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("radio", {
        name: /Bisherige Preise beibehalten/
      })
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Regel löschen" })
    );

    expect(screen.queryByText("171–180")).not.toBeInTheDocument();
    expect(saved[saved.length - 1]?.priceRules.map((rule) => rule.id)).toEqual([1]);
  });
});
