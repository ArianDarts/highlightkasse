import { useRef, useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  archiveMember,
  createSeason,
  createTeamProfile,
  type Season
} from "../../domain";
import { MembersPage } from "./MembersPage";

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

  return <MembersPage season={season} applyUpdate={applyUpdate} />;
}

describe("Mitglieder-Seite", () => {
  it("zeigt aktive und archivierte Mitglieder mit Soll und Highlight-Anzahl", () => {
    const season = archiveMember(baseSeason(), 2, "B");
    render(<Harness initial={season} />);

    const aliceRow = screen.getByText("Alice").closest("tr");
    const bobRow = screen.getByText("Bob").closest("tr");

    expect(aliceRow).not.toBeNull();
    expect(bobRow).not.toBeNull();
    expect(within(aliceRow as HTMLElement).getByText("0,00 €")).toBeInTheDocument();
    expect(within(aliceRow as HTMLElement).getByText("1")).toBeInTheDocument();
    expect(within(bobRow as HTMLElement).getByText("0,50 €")).toBeInTheDocument();
    expect(within(bobRow as HTMLElement).getByText("ehemalig")).toBeInTheDocument();
    expect(
      within(bobRow as HTMLElement).getByText(/Option B · archiviert am/)
    ).toBeInTheDocument();
  });

  it("kennzeichnet ein unvollständiges Soll bei fehlender Preisregel", () => {
    let season = baseSeason();
    season = addSingleHighlight(season, {
      id: 2,
      gameDayId: 1,
      category: "highscore",
      numericValue: 200,
      throwerMemberId: 1
    });
    render(<Harness initial={season} />);

    // Der Werfer eines Einzel-Highlights zahlt unabhängig vom Preis nichts;
    // sein Soll ist vollständig. Die nicht werfenden Mitglieder zahlen sonst
    // den vollen Preis und haben daher ein unvollständiges Soll.
    const aliceRow = screen.getByText("Alice").closest("tr");
    const bobRow = screen.getByText("Bob").closest("tr");
    expect(aliceRow).not.toBeNull();
    expect(bobRow).not.toBeNull();
    expect(
      within(aliceRow as HTMLElement).queryByText("unvollständig")
    ).not.toBeInTheDocument();
    expect(
      within(bobRow as HTMLElement).getByText("unvollständig")
    ).toBeInTheDocument();
  });

  it("legt ein Mitglied über den Dialog an", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await user.click(
      screen.getByRole("button", { name: "Mitglied hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied hinzufügen"
    });

    await user.type(within(dialog).getByLabelText(/Name/), "Carla");
    await user.click(
      within(dialog).getByRole("button", { name: "Mitglied hinzufügen" })
    );

    expect(await screen.findByText("Carla")).toBeInTheDocument();
  });

  it("archiviert mit Option A und zeigt vorher die Auswirkung", async () => {
    const user = userEvent.setup();
    const withLateMember = addMember(baseSeason(), {
      id: 3,
      displayName: "Carla"
    });
    render(<Harness initial={withLateMember} />);

    await user.click(
      screen.getByRole("button", { name: "Carla archivieren" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied archivieren: Carla"
    });

    await user.click(
      within(dialog).getByRole("radio", { name: /Option A – Beitrag für alles/ })
    );

    expect(
      within(dialog).getByText(/Betroffene Spieltage: Spieltag 1/)
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText(/\+0,50 €/)).toHaveLength(2);

    await user.click(
      within(dialog).getByRole("button", { name: "Archivieren" })
    );

    const carlaRow = (await screen.findByText("Carla")).closest("tr");
    expect(carlaRow).not.toBeNull();
    expect(within(carlaRow as HTMLElement).getByText("ehemalig")).toBeInTheDocument();
    expect(
      within(carlaRow as HTMLElement).getByText(/Option A · archiviert am/)
    ).toBeInTheDocument();
  });

  it("reaktiviert ein archiviertes Mitglied", async () => {
    const user = userEvent.setup();
    const season = archiveMember(baseSeason(), 2, "B");
    render(<Harness initial={season} />);

    await user.click(screen.getByRole("button", { name: "Bob reaktivieren" }));
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied reaktivieren: Bob"
    });

    await user.click(
      within(dialog).getByRole("button", { name: "Reaktivieren" })
    );

    const bobRow = (await screen.findByText("Bob")).closest("tr");
    expect(bobRow).not.toBeNull();
    expect(within(bobRow as HTMLElement).getByText("aktiv")).toBeInTheDocument();
    expect(
      within(bobRow as HTMLElement).getByText(/Reaktiviert am/)
    ).toBeInTheDocument();
  });

  it("bearbeitet den Namen eines Mitglieds", async () => {
    const user = userEvent.setup();
    render(<Harness initial={baseSeason()} />);

    await user.click(
      screen.getByRole("button", { name: "Alice bearbeiten" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied bearbeiten"
    });

    const nameInput = within(dialog).getByLabelText(/Name/);
    await user.clear(nameInput);
    await user.type(nameInput, "Alice Neu");
    await user.click(
      within(dialog).getByRole("button", { name: "Änderungen speichern" })
    );

    expect(await screen.findByText("Alice Neu")).toBeInTheDocument();
  });
});
