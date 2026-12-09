import { useRef, useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  archiveMember,
  createSeason,
  createTeamProfile,
  deleteGameDay as deleteGameDayDomain,
  deleteMember,
  deletePriceRule,
  renameMember,
  setGameDayMemberLiability,
  type Season
} from "../../domain";
import { GameDaysPage } from "./GameDaysPage";

function baseSeason(
  memberNames: readonly string[] = ["Alice", "Bob", "Carla"]
): Season {
  let season = createSeason(
    createTeamProfile({
      profileName: "Testmannschaft",
      seasonLabel: "2026/27"
    })
  );
  memberNames.forEach((name, index) => {
    season = addMember(season, { id: index + 1, displayName: name });
  });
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
    category: "shortleg",
    rangeMin: 18,
    rangeMax: 20,
    pricePerPayerCents: 100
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

  const deleteGameDay = async (gameDayId: number) => {
    const next = deleteGameDayDomain(seasonRef.current, gameDayId);
    seasonRef.current = next;
    setSeason(next);
    return next;
  };

  return (
    <GameDaysPage
      season={season}
      applyUpdate={applyUpdate}
      deleteGameDay={deleteGameDay}
    />
  );
}

async function openGameDay(
  user: ReturnType<typeof userEvent.setup>,
  name = "Spieltag 1"
) {
  const row = screen.getByText(name).closest("tr");
  expect(row).not.toBeNull();
  await user.click(within(row as HTMLElement).getByRole("button", { name: "Öffnen" }));
}

function eventsPanel(): HTMLElement {
  const heading = screen.getByRole("heading", { name: "Erfasste Highlights" });
  const section = heading.closest("section");
  if (!section) {
    throw new Error("Ereignisbereich nicht gefunden.");
  }
  return section as HTMLElement;
}

function liabilityPanel(): HTMLElement {
  const heading = screen.getByRole("heading", {
    name: "Beitragspflicht an diesem Spieltag"
  });
  const section = heading.closest("section");
  if (!section) {
    throw new Error("Beitragspflicht-Bereich nicht gefunden.");
  }
  return section as HTMLElement;
}

describe("Spieltage-Seite", () => {
  it("legt einen Spieltag an und zeigt anschließend die Detailansicht", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason([])} />);

    await user.click(
      screen.getAllByRole("button", { name: "Spieltag erstellen" })[0]
    );
    const dialog = screen.getByRole("dialog", { name: "Spieltag erstellen" });

    await user.type(within(dialog).getByLabelText(/Name/), "Derby");
    await user.type(
      within(dialog).getByLabelText(/Gegner/),
      "DC Musterstadt"
    );
    await user.selectOptions(
      within(dialog).getByLabelText(/Spielort/),
      "home"
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Spieltag erstellen" })
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Derby" })
    ).toBeInTheDocument();
    expect(screen.getByText(/DC Musterstadt/)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "← Zur Spieltagsübersicht" })
    );
    expect(screen.getByRole("heading", { level: 1, name: "Spieltage" })).toBeInTheDocument();
    expect(screen.getByText("Derby")).toBeInTheDocument();
  });

  it("öffnet mit einer Startvorgabe direkt die Spieltagsdetailansicht", () => {
    render(
      <GameDaysPage
        season={baseSeason()}
        applyUpdate={async (mutator) => mutator(baseSeason())}
        deleteGameDay={async () => baseSeason()}
        initialGameDayId={1}
      />
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Spieltag 1" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "← Zur Spieltagsübersicht" })
    ).toBeInTheDocument();
  });

  it("bearbeitet Name und optionale Angaben eines Spieltags", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Spieltag bearbeiten" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Spieltag bearbeiten"
    });

    const nameInput = within(dialog).getByLabelText(/Name/);
    await user.clear(nameInput);
    await user.type(nameInput, "Derby");
    await user.type(within(dialog).getByLabelText(/Gegner/), "Gegner X");
    await user.click(
      within(dialog).getByRole("button", { name: "Änderungen speichern" })
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Derby" })
    ).toBeInTheDocument();
    expect(screen.getByText(/Gegner X/)).toBeInTheDocument();
  });

  it("löscht einen Spieltag mit Highlights erst nach Bestätigung", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addSingleHighlight(season, {
      gameDayId: 1,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 1
    });
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(screen.getByRole("button", { name: "Spieltag löschen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Spieltag löschen: Spieltag 1"
    });

    const confirm = within(dialog).getByRole("button", {
      name: "Endgültig löschen"
    });
    expect(confirm).toBeDisabled();

    await user.click(
      within(dialog).getByRole("checkbox", {
        name: /endgültig gelöscht/
      })
    );
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(
      await screen.findByRole("heading", { name: "Noch keine Spieltage" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Spieltag 1")).not.toBeInTheDocument();
  });

  it("erfasst ein Einzel-Highlight und berechnet den Beitrag", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });

    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.type(within(dialog).getByLabelText(/Wert/), "17");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    const events = eventsPanel();
    const row = (await within(events).findByText(/15–17 · 0,50 €/)).closest(
      "tr"
    );
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText("Alice")).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText("Einzel")).toBeInTheDocument();

    const summary = screen.getByText("Gesamtbetrag").closest("div");
    expect(summary).not.toBeNull();
    expect(within(summary as HTMLElement).getByText("1,00 €")).toBeInTheDocument();
  });

  it("bearbeitet Wert und Werfer eines Einzel-Highlights", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addSingleHighlight(season, {
      gameDayId: 1,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 1
    });
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight 1 bearbeiten" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight bearbeiten"
    });

    const valueInput = within(dialog).getByLabelText(/Wert/);
    await user.clear(valueInput);
    await user.type(valueInput, "16");
    await user.selectOptions(within(dialog).getByLabelText(/^Werfer/), "Bob");
    await user.click(
      within(dialog).getByRole("button", { name: "Änderungen speichern" })
    );

    const events = eventsPanel();
    const row = (await within(events).findByText("Bob")).closest("tr");
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText("16")).toBeInTheDocument();
    expect(
      within(row as HTMLElement).getByText(/15–17 · 0,50 €/)
    ).toBeInTheDocument();
  });

  it("bearbeitet nur den Wert eines historischen Highlights mit archiviertem Werfer", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addSingleHighlight(season, {
      gameDayId: 1,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 2
    });
    season = archiveMember(season, 2, "B");
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight 1 bearbeiten" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight bearbeiten"
    });

    const valueInput = within(dialog).getByLabelText(/Wert/);
    await user.clear(valueInput);
    await user.type(valueInput, "16");
    await user.click(
      within(dialog).getByRole("button", { name: "Änderungen speichern" })
    );

    const events = eventsPanel();
    const row = (await within(events).findByText("Bob")).closest("tr");
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText("16")).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText(/15–17 · 0,50 €/)).toBeInTheDocument();
  });

  it("löscht ein Highlight nach Bestätigung und berechnet neu", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addSingleHighlight(season, {
      gameDayId: 1,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 1
    });
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight 1 löschen" })
    );
    const dialog = screen.getByRole("dialog", { name: "Highlight löschen" });
    await user.click(
      within(dialog).getByRole("button", { name: "Highlight löschen" })
    );

    expect(
      await screen.findByText("Noch keine Highlights an diesem Spieltag erfasst.")
    ).toBeInTheDocument();
    const summary = screen.getByText("Gesamtbetrag").closest("div");
    expect(summary).not.toBeNull();
    expect(within(summary as HTMLElement).getByText("0,00 €")).toBeInTheDocument();
  });

  it("erfasst ein Doppel-Shortleg als ein Ereignis mit zwei Werfern", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });

    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.selectOptions(
      within(dialog).getByLabelText("Art"),
      "double"
    );
    await user.type(within(dialog).getByLabelText(/Wert/), "20");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer 1/),
      "Alice"
    );

    const secondThrower = within(dialog).getByLabelText(/^Werfer 2/);
    expect(
      within(secondThrower).getByRole("option", { name: "Alice" })
    ).toBeDisabled();

    await user.selectOptions(secondThrower, "Bob");
    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    const events = eventsPanel();
    const row = (await within(events).findByText("Alice & Bob")).closest("tr");
    expect(row).not.toBeNull();
    expect(
      within(row as HTMLElement).getByText("Doppel-Shortleg")
    ).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText("20")).toBeInTheDocument();
  });

  it("zeigt die Detailbereiche in der vorgegebenen Reihenfolge", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);

    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "Erfasste Highlights",
      "Mitglieder-Highlight-Raster",
      "Doppel-Shortlegs",
      "Beitragspflicht je Mitglied",
      "Doppel-Shortleg-Abrechnung",
      "Beitragspflicht an diesem Spieltag"
    ]);

    const summaryCard = screen.getByText("Gesamtbetrag").closest(
      ".summary-card"
    );
    const eventsHeading = screen.getByRole("heading", {
      name: "Erfasste Highlights"
    });
    expect(summaryCard).not.toBeNull();
    expect(
      (summaryCard as HTMLElement).compareDocumentPosition(eventsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const eventsSection = eventsHeading.closest("section");
    expect(eventsSection).not.toBeNull();
    expect(
      within(eventsSection as HTMLElement).getByRole("button", {
        name: "Highlight hinzufügen"
      })
    ).toBeInTheDocument();
  });

  it("bietet keine separate Schaltfläche für Doppel-Shortlegs mehr an", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);

    expect(
      screen.queryByRole("button", { name: "Doppel-Shortleg hinzufügen" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /Doppel-Shortlegs werden über „Highlight hinzufügen“/
      )
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    expect(within(dialog).getByLabelText("Art")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("option", {
        name: "Doppel-Shortleg (zwei Werfer)"
      })
    ).toBeInTheDocument();
  });

  it("bietet archivierte Mitglieder nicht an, aber nachträglich angelegte", async () => {
    const user = userEvent.setup();
    let season = baseSeason(["Alice", "Bob"]);
    season = archiveMember(season, 2, "B");
    season = addMember(season, { id: 3, displayName: "Carla" });
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });

    const thrower = within(dialog).getByLabelText(/^Werfer/);
    expect(
      within(thrower).getByRole("option", { name: "Alice" })
    ).toBeInTheDocument();
    expect(
      within(thrower).getByRole("option", { name: "Carla" })
    ).toBeInTheDocument();
    expect(
      within(thrower).queryByRole("option", { name: /Bob/ })
    ).not.toBeInTheDocument();
  });

  it("ändert die Doppel-Shortleg-Option nach Vorschau und berechnet neu", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addDoubleShortleg(season, {
      gameDayId: 1,
      numericValue: 20,
      throwerMemberIds: [1, 2]
    });
    render(<Harness initial={season} />);

    await openGameDay(user);
    const summary = screen.getByText("Gesamtbetrag").closest("div");
    expect(summary).not.toBeNull();
    expect(within(summary as HTMLElement).getByText("1,00 €")).toBeInTheDocument();

    await user.click(
      screen.getByRole("radio", { name: /Option B – Hälfte je Werfer/ })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Doppel-Shortleg-Option ändern"
    });
    expect(within(dialog).getByText(/1,00 € → 2,00 €/)).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Option übernehmen" })
    );

    const updatedSummary = (await screen.findByText("Gesamtbetrag")).closest(
      "div"
    );
    expect(updatedSummary).not.toBeNull();
    expect(
      within(updatedSummary as HTMLElement).getByText("2,00 €")
    ).toBeInTheDocument();
  });

  it("filtert die Ereignisliste über eine Rasterzelle", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addSingleHighlight(season, {
      gameDayId: 1,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 1
    });
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", {
        name: "Alice: Shortleg 15–17 – 1 Highlight"
      })
    );

    const chip = screen.getByText(/Filter:/).closest("div");
    expect(chip).not.toBeNull();
    expect(within(chip as HTMLElement).getByText("Alice")).toBeInTheDocument();
    expect(
      within(chip as HTMLElement).getByText(/Shortleg 15–17/)
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Filter aufheben" })
    );
    expect(screen.queryByText(/Filter: Alice/)).not.toBeInTheDocument();
  });

  it("kennzeichnet Highlights ohne gültige Preisregel", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = {
      ...season,
      priceRules: season.priceRules.filter((rule) => rule.id === 1)
    };
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });

    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.type(within(dialog).getByLabelText(/Wert/), "19");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    expect(
      within(dialog).getByText(/keine gültige Preisregel/)
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    expect(
      await screen.findByText("1 Highlight hat keine gültige Preisregel.")
    ).toBeInTheDocument();
    expect(screen.getByText("keine gültige Preisregel")).toBeInTheDocument();
  });

  it("kennzeichnet beibehaltene Preise auch nach gelöschter Preisregel", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addDoubleShortleg(season, {
      gameDayId: 1,
      numericValue: 20,
      throwerMemberIds: [1, 2]
    });
    season = deletePriceRule(season, 2, "keep-prices");
    render(<Harness initial={season} />);

    await openGameDay(user);

    const events = eventsPanel();
    const eventRow = within(events).getByText("Alice & Bob").closest("tr");
    expect(eventRow).not.toBeNull();
    expect(
      within(eventRow as HTMLElement).getByText(/18–20 · 1,00 €/)
    ).toBeInTheDocument();
    const badge = within(eventRow as HTMLElement).getByText("beibehalten");
    expect(badge.getAttribute("title")).toContain("früheren Regelzuordnung");

    const doubleTable = screen.getByRole("table", {
      name: "Doppel-Shortlegs"
    });
    const doubleRow = within(doubleTable).getByText("Alice").closest("tr");
    expect(doubleRow).not.toBeNull();
    expect(
      within(doubleRow as HTMLElement).getByText(/18–20 · 1,00 €/)
    ).toBeInTheDocument();
    expect(
      within(doubleRow as HTMLElement).getByText("beibehalten")
    ).toBeInTheDocument();
  });

  it("zeigt historische Werfer gelöschter Mitglieder und bietet sie nicht erneut an", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addSingleHighlight(season, {
      id: 1,
      gameDayId: 1,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 1
    });
    season = addDoubleShortleg(season, {
      id: 2,
      gameDayId: 1,
      numericValue: 16,
      throwerMemberIds: [1, 2]
    });
    season = addDoubleShortleg(season, {
      id: 3,
      gameDayId: 1,
      numericValue: 18,
      throwerMemberIds: [1, 3]
    });
    season = deleteMember(season, 1, "keep-highlights");
    season = deleteMember(season, 2, "keep-highlights");
    render(<Harness initial={season} />);

    await openGameDay(user);

    const events = eventsPanel();
    const singleRow = within(events).getByText("Alice").closest("tr");
    expect(singleRow).not.toBeNull();
    expect(
      within(singleRow as HTMLElement).getByText(
        "historische Werfer (Mitglied gelöscht)"
      )
    ).toBeInTheDocument();
    const doubleEventRow = within(events)
      .getByText("Alice & Bob")
      .closest("tr");
    expect(doubleEventRow).not.toBeNull();
    expect(
      within(doubleEventRow as HTMLElement).getByText(
        "historische Werfer (Mitglied gelöscht)"
      )
    ).toBeInTheDocument();

    const doubleTable = screen.getByRole("table", {
      name: "Doppel-Shortlegs"
    });
    const oneHistoricalRow = within(doubleTable)
      .getByText("Carla")
      .closest("tr");
    expect(oneHistoricalRow).not.toBeNull();
    expect(
      within(oneHistoricalRow as HTMLElement).getAllByText(
        "historischer Werfer"
      )
    ).toHaveLength(1);

    const twoHistoricalRow = within(doubleTable)
      .getByText("Bob")
      .closest("tr");
    expect(twoHistoricalRow).not.toBeNull();
    expect(
      within(twoHistoricalRow as HTMLElement).getAllByText(
        "historischer Werfer"
      )
    ).toHaveLength(2);

    await user.click(
      screen.getByRole("button", { name: "Highlight 1 bearbeiten" })
    );
    const editDialog = screen.getByRole("dialog", {
      name: "Highlight bearbeiten"
    });
    expect(
      within(editDialog).queryByLabelText(/^Werfer/)
    ).not.toBeInTheDocument();
    expect(within(editDialog).getByText("Alice")).toBeInTheDocument();
    expect(
      within(editDialog).getByText("historischer Werfer (Mitglied gelöscht)")
    ).toBeInTheDocument();
    await user.click(
      within(editDialog).getByRole("button", { name: "Abbrechen" })
    );

    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const addDialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    const thrower = within(addDialog).getByLabelText(/^Werfer/);
    expect(
      within(thrower).queryByRole("option", { name: /Alice/ })
    ).not.toBeInTheDocument();
    expect(
      within(thrower).queryByRole("option", { name: /Bob/ })
    ).not.toBeInTheDocument();
    expect(
      within(thrower).getByRole("option", { name: "Carla" })
    ).toBeInTheDocument();
  });

  it("zeigt verständliche Fehler bei leerem Namen und ungültigem Wert", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await user.click(
      screen.getAllByRole("button", { name: "Spieltag erstellen" })[0]
    );
    let dialog = screen.getByRole("dialog", { name: "Spieltag erstellen" });
    await user.type(within(dialog).getByLabelText(/Name/), "   ");
    await user.click(
      within(dialog).getByRole("button", { name: "Spieltag erstellen" })
    );
    expect(
      within(dialog).getByText("Der Spieltagsname ist Pflicht.")
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Abbrechen" }));

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    dialog = screen.getByRole("dialog", { name: "Highlight hinzufügen" });
    await user.type(within(dialog).getByLabelText(/Wert/), "abc");
    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );
    expect(
      within(dialog).getByText(
        "Der Highlight-Wert muss eine nicht negative ganze Zahl sein."
      )
    ).toBeInTheDocument();
  });

  it("zeigt die Anzahl standardmäßig als 1 und nur beim Hinzufügen", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addSingleHighlight(season, {
      gameDayId: 1,
      category: "shortleg",
      numericValue: 17,
      throwerMemberId: 1
    });
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const addDialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    const count = within(addDialog).getByLabelText("Anzahl");
    expect(count).toHaveValue(1);
    expect(count).toHaveAttribute("type", "number");
    expect(count).toHaveAttribute("min", "1");
    expect(count).toHaveAttribute("step", "1");
    await user.click(
      within(addDialog).getByRole("button", { name: "Abbrechen" })
    );

    await user.click(
      screen.getByRole("button", { name: "Highlight 1 bearbeiten" })
    );
    const editDialog = screen.getByRole("dialog", {
      name: "Highlight bearbeiten"
    });
    expect(within(editDialog).queryByLabelText("Anzahl")).not.toBeInTheDocument();
  });

  it("legt bei Anzahl 1 genau ein Highlight wie bisher an", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.type(within(dialog).getByLabelText(/Wert/), "17");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    expect(within(dialog).getByLabelText("Anzahl")).toHaveValue(1);

    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    const events = eventsPanel();
    expect(
      await within(events).findAllByRole("button", {
        name: /Highlight \d+ bearbeiten/
      })
    ).toHaveLength(1);
    const summary = screen.getByText("Gesamtbetrag").closest("div");
    expect(summary).not.toBeNull();
    expect(within(summary as HTMLElement).getByText("1,00 €")).toBeInTheDocument();
  });

  it("legt mit Anzahl 2 zwei eigenständige Highscores an und aktualisiert die Ansicht", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = addPriceRule(season, {
      id: 3,
      category: "highscore",
      rangeMin: 171,
      rangeMax: 180,
      pricePerPayerCents: 50
    });
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.type(within(dialog).getByLabelText(/Wert/), "180");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    const count = within(dialog).getByLabelText("Anzahl");
    await user.clear(count);
    await user.type(count, "2");

    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    const events = eventsPanel();
    expect(
      await within(events).findAllByRole("button", {
        name: /Highlight \d+ bearbeiten/
      })
    ).toHaveLength(2);
    expect(within(events).getAllByText("Alice")).toHaveLength(2);
    expect(within(events).getAllByText("Highscore")).toHaveLength(2);
    expect(within(events).getAllByText("180")).toHaveLength(2);

    const summary = screen.getByText("Gesamtbetrag").closest("div");
    expect(summary).not.toBeNull();
    expect(within(summary as HTMLElement).getByText("2,00 €")).toBeInTheDocument();
  });

  it("legt mit Anzahl 2 zwei Doppel-Shortlegs mit denselben Werfern an", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.selectOptions(within(dialog).getByLabelText("Art"), "double");
    await user.type(within(dialog).getByLabelText(/Wert/), "20");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer 1/),
      "Alice"
    );
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer 2/),
      "Bob"
    );
    const count = within(dialog).getByLabelText("Anzahl");
    await user.clear(count);
    await user.type(count, "2");

    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    const events = eventsPanel();
    expect(
      await within(events).findAllByRole("button", {
        name: /Highlight \d+ bearbeiten/
      })
    ).toHaveLength(2);
    expect(within(events).getAllByText("Alice & Bob")).toHaveLength(2);
    expect(within(events).getAllByText("Doppel-Shortleg")).toHaveLength(2);
    expect(within(events).getAllByText("20")).toHaveLength(2);
  });

  it("lehnt ungültige Anzahlen ab und behält den Dialog mit den Eingaben", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.type(within(dialog).getByLabelText(/Wert/), "17");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    const count = within(dialog).getByLabelText("Anzahl");

    for (const invalidCount of ["0", "1.5"]) {
      await user.clear(count);
      await user.type(count, invalidCount);
      await user.click(
        within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
      );

      expect(
        within(dialog).getByText(
          "Die Anzahl muss eine positive ganze Zahl sein."
        )
      ).toBeInTheDocument();
      expect(dialog).toBeInTheDocument();
      expect(within(dialog).getByLabelText(/Wert/)).toHaveValue("17");
      expect(within(dialog).getByLabelText(/^Werfer/)).toHaveValue("1");
    }
  });

  it("zeigt einen Speicherfehler an und behält die Eingaben", async () => {
    const user = userEvent.setup();
    const initial = baseSeason();
    render(
      <GameDaysPage
        season={initial}
        applyUpdate={async () => {
          throw new Error("Speichern fehlgeschlagen");
        }}
        deleteGameDay={async () => initial}
      />
    );

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.type(within(dialog).getByLabelText(/Wert/), "17");
    await user.selectOptions(
      within(dialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    const count = within(dialog).getByLabelText("Anzahl");
    await user.clear(count);
    await user.type(count, "2");

    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    expect(
      await within(dialog).findByText("Speichern fehlgeschlagen")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Highlight hinzufügen" })
    ).toBe(dialog);
    expect(within(dialog).getByLabelText(/Wert/)).toHaveValue("17");
    expect(within(dialog).getByLabelText(/^Werfer/)).toHaveValue("1");
    expect(within(dialog).getByLabelText("Anzahl")).toHaveValue(2);
  });

  it("zeigt alle Spieltag-Snapshots mit Snapshot-Namen und ohne spätere Mitglieder", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = archiveMember(season, 2, "A");
    season = renameMember(season, 2, "Robert");
    season = addMember(season, { id: 4, displayName: "Dana" });
    render(<Harness initial={season} />);

    await openGameDay(user);
    const panel = liabilityPanel();
    const checkboxes = within(panel).getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(3);
    expect(within(panel).getByRole("checkbox", { name: "Alice" })).toBeChecked();
    expect(
      within(panel).getByRole("checkbox", { name: /Bob/ })
    ).toBeChecked();
    expect(
      within(panel).getByText("ehemaliges Mitglied")
    ).toBeInTheDocument();
    expect(within(panel).queryByText("Robert")).not.toBeInTheDocument();
    expect(
      within(panel).queryByRole("checkbox", { name: /Dana/ })
    ).not.toBeInTheDocument();
  });

  it("spiegelt die gespeicherte Beitragspflicht und schaltet sie um", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = setGameDayMemberLiability(season, 1, 1, false);
    render(<Harness initial={season} />);

    await openGameDay(user);
    let panel = liabilityPanel();
    expect(
      within(panel).getByRole("checkbox", { name: "Alice" })
    ).not.toBeChecked();
    expect(within(panel).getByRole("checkbox", { name: /Bob/ })).toBeChecked();
    expect(
      within(panel).getByRole("checkbox", { name: "Carla" })
    ).toBeChecked();

    await user.click(
      within(panel).getByRole("checkbox", { name: "Alice" })
    );
    panel = liabilityPanel();
    expect(
      within(panel).getByRole("checkbox", { name: "Alice" })
    ).toBeChecked();
    await waitFor(() => {
      const card = screen
        .getByText("Beitragspflichtige")
        .closest(".summary-card") as HTMLElement;
      expect(within(card).getByText("3")).toBeInTheDocument();
    });

    await user.click(
      within(panel).getByRole("checkbox", { name: "Alice" })
    );
    panel = liabilityPanel();
    expect(
      within(panel).getByRole("checkbox", { name: "Alice" })
    ).not.toBeChecked();
    await waitFor(() => {
      const card = screen
        .getByText("Beitragspflichtige")
        .closest(".summary-card") as HTMLElement;
      expect(within(card).getByText("2")).toBeInTheDocument();
    });
  });

  it("bietet nicht beitragspflichtige Mitglieder weiterhin als Werfer an", async () => {
    const user = userEvent.setup();
    let season = baseSeason();
    season = setGameDayMemberLiability(season, 1, 1, false);
    render(<Harness initial={season} />);

    await openGameDay(user);
    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    const thrower = within(dialog).getByLabelText(/^Werfer/);
    expect(
      within(thrower).getByRole("option", { name: "Alice" })
    ).toBeInTheDocument();

    await user.selectOptions(
      within(dialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.type(within(dialog).getByLabelText(/Wert/), "17");
    await user.selectOptions(thrower, "Alice");
    await user.click(
      within(dialog).getByRole("button", { name: "Highlight hinzufügen" })
    );

    const events = eventsPanel();
    expect(await within(events).findByText("Alice")).toBeInTheDocument();
    expect(
      within(events).getByText(/15–17 · 0,50 €/)
    ).toBeInTheDocument();
  });

  it("zeigt einen Speicherfehler und behält den tatsächlich gespeicherten Checkbox-Zustand", async () => {
    const user = userEvent.setup();
    const initial = baseSeason();
    render(
      <GameDaysPage
        season={initial}
        applyUpdate={async () => {
          throw new Error("Speichern fehlgeschlagen");
        }}
        deleteGameDay={async () => initial}
      />
    );

    await openGameDay(user);
    const alice = within(liabilityPanel()).getByRole("checkbox", {
      name: "Alice"
    });
    expect(alice).toBeChecked();
    await user.click(alice);

    expect(
      await screen.findByText("Speichern fehlgeschlagen")
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        within(liabilityPanel()).getByRole("checkbox", { name: "Alice" })
      ).toBeChecked();
    });
    const card = screen
      .getByText("Beitragspflichtige")
      .closest(".summary-card") as HTMLElement;
    expect(within(card).getByText("3")).toBeInTheDocument();
  });

  it("behält bei schnellen aufeinanderfolgenden Änderungen beide Zustände", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await openGameDay(user);
    let panel = liabilityPanel();
    await user.click(
      within(panel).getByRole("checkbox", { name: "Alice" })
    );
    panel = liabilityPanel();
    await user.click(
      within(panel).getByRole("checkbox", { name: /Bob/ })
    );

    await waitFor(() => {
      panel = liabilityPanel();
      expect(
        within(panel).getByRole("checkbox", { name: "Alice" })
      ).not.toBeChecked();
      expect(
        within(panel).getByRole("checkbox", { name: /Bob/ })
      ).not.toBeChecked();
      expect(
        within(panel).getByRole("checkbox", { name: "Carla" })
      ).toBeChecked();
    });
  });
});
