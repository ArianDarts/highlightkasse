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

function Harness({ initial }: { initial: Season }) {
  const seasonRef = useRef(initial);
  const [season, setSeason] = useState(initial);

  const applyUpdate = async (mutator: (current: Season) => Season) => {
    const next = mutator(seasonRef.current);
    seasonRef.current = next;
    setSeason(next);
    return next;
  };

  const deletePriceRule = async (
    ruleId: number,
    strategy: RuleDeletionStrategy
  ) => {
    const next = deletePriceRuleDomain(seasonRef.current, ruleId, strategy);
    seasonRef.current = next;
    setSeason(next);
    return next;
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
    render(<Harness initial={baseSeason()} />);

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
    expect(within(previewDialog).getByText(/\+0,30 €/)).toBeInTheDocument();

    await user.click(
      within(previewDialog).getByRole("button", {
        name: "Änderung bestätigen"
      })
    );

    expect(await screen.findByText("0,80 €")).toBeInTheDocument();
  });

  it("löscht eine Regel und behält die betroffenen Highlights", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 löschen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Preisregel löschen: Shortleg 15–17"
    });

    expect(
      within(dialog).getByRole("radio", {
        name: /Zugehörige Highlights ebenfalls löschen/
      })
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("radio", {
        name: /Zugehörige Highlights behalten/
      })
    ).toBeChecked();

    await user.click(
      within(dialog).getByRole("button", { name: "Regel löschen" })
    );

    expect(
      await screen.findByText(/1 Highlight ist keiner gültigen Preisregel/)
    ).toBeInTheDocument();
    expect(screen.queryByText("15–17")).not.toBeInTheDocument();
  });

  it("löscht eine Regel samt betroffenen Highlights", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 löschen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Preisregel löschen: Shortleg 15–17"
    });

    await user.click(
      within(dialog).getByRole("radio", {
        name: /Zugehörige Highlights ebenfalls löschen/
      })
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Regel löschen" })
    );

    expect(screen.queryByText("15–17")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/keiner gültigen Preisregel zugeordnet/)
    ).not.toBeInTheDocument();
  });
});
