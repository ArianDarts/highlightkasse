import { useRef, useState } from "react";
import { render, screen, within } from "@testing-library/react";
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
  deleteMember as deleteMemberDomain,
  type MemberDeletionStrategy,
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

function deletionSeason(): Season {
  let season = baseSeason();
  season = addDoubleShortleg(season, {
    id: 2,
    gameDayId: 1,
    numericValue: 16,
    throwerMemberIds: [1, 2]
  });
  return season;
}

function Harness({
  initial,
  deleteError,
  onSeason
}: {
  initial: Season;
  deleteError?: string;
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

  const deleteMember = async (
    memberId: number,
    strategy: MemberDeletionStrategy
  ) => {
    if (deleteError) {
      throw new Error(deleteError);
    }
    return commit(deleteMemberDomain(seasonRef.current, memberId, strategy));
  };

  return (
    <MembersPage
      season={season}
      applyUpdate={applyUpdate}
      deleteMember={deleteMember}
    />
  );
}

function summaryValue(dialog: HTMLElement, label: string): string {
  const term = within(dialog).getByText(label);
  return term.parentElement?.querySelector("dd")?.textContent ?? "";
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

  it("zeigt vor der Löschung die Vorschau und löscht Mitglied samt Highlights", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(
      <Harness
        initial={deletionSeason()}
        onSeason={(next) => saved.push(next)}
      />
    );

    await user.click(screen.getByRole("button", { name: "Alice löschen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied löschen: Alice"
    });

    expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
    const confirm = within(dialog).getByRole("button", {
      name: "Mitglied löschen"
    });
    expect(confirm).toBeDisabled();
    expect(
      within(dialog).getByText(/Bitte wählen Sie eine Variante/)
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("radio", {
        name: /Mitglied und alle Highlights löschen/
      })
    );

    expect(confirm).toBeEnabled();
    expect(summaryValue(dialog, "Betroffene Highlights")).toBe("2");
    expect(summaryValue(dialog, "Betroffene Spieltage")).toBe("Spieltag 1");
    expect(summaryValue(dialog, "Betroffene Doppel-Shortlegs")).toBe("1");
    expect(summaryValue(dialog, "Kasse gesamt")).toContain(
      "0,50 € → 0,00 €"
    );
    expect(summaryValue(dialog, "Kasse gesamt")).toContain("-0,50 €");
    expect(summaryValue(dialog, "Soll des Mitglieds")).toContain(
      "0,00 € → 0,00 €"
    );
    expect(summaryValue(dialog, "Verbleibende Mitglieder")).toBe("1");
    expect(
      within(dialog).getByText("2 Highlights werden endgültig gelöscht.")
    ).toBeInTheDocument();

    await user.click(confirm);

    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    const applied = saved[saved.length - 1];
    expect(applied.members.map((member) => member.displayName)).toEqual([
      "Bob"
    ]);
    expect(applied.highlights).toHaveLength(0);
  });

  it("behält bei der zweiten Variante die Highlights mit historischem Werfernamen", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(
      <Harness
        initial={deletionSeason()}
        onSeason={(next) => saved.push(next)}
      />
    );

    await user.click(screen.getByRole("button", { name: "Alice löschen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied löschen: Alice"
    });

    await user.click(
      within(dialog).getByRole("radio", {
        name: /Mitglied löschen, Highlights behalten/
      })
    );

    expect(summaryValue(dialog, "Betroffene Highlights")).toBe("2");
    expect(summaryValue(dialog, "Betroffene Spieltage")).toBe("Spieltag 1");
    expect(summaryValue(dialog, "Betroffene Doppel-Shortlegs")).toBe("1");
    expect(summaryValue(dialog, "Kasse gesamt")).toContain(
      "0,50 € → 0,50 €"
    );
    expect(summaryValue(dialog, "Kasse gesamt")).toContain("0,00 €");
    expect(summaryValue(dialog, "Verbleibende Mitglieder")).toBe("1");
    expect(
      within(dialog).getByText(
        /2 Highlights bleiben mit dem historischen Werfernamen/
      )
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/2 Werferzuordnungen werden vom Mitglied gelöst/)
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Mitglied löschen" })
    );

    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    const applied = saved[saved.length - 1];
    expect(applied.members.map((member) => member.displayName)).toEqual([
      "Bob"
    ]);
    expect(applied.highlights).toHaveLength(2);

    const single = applied.highlights.find((highlight) => highlight.id === 1);
    expect(single?.throwers[0].memberId).toBeNull();
    expect(single?.throwers[0].displayNameSnapshot).toBe("Alice");

    const double = applied.highlights.find((highlight) => highlight.id === 2);
    expect(double?.throwers).toHaveLength(2);
    expect(double?.throwers.some((thrower) => thrower.memberId === null)).toBe(
      true
    );
    expect(double?.throwers.some((thrower) => thrower.memberId === 2)).toBe(
      true
    );
  });

  it("bricht die Löschung ohne Änderung ab", async () => {
    const user = userEvent.setup();
    const saved: Season[] = [];
    render(
      <Harness
        initial={deletionSeason()}
        onSeason={(next) => saved.push(next)}
      />
    );

    await user.click(screen.getByRole("button", { name: "Alice löschen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied löschen: Alice"
    });

    await user.click(
      within(dialog).getByRole("radio", {
        name: /Mitglied löschen, Highlights behalten/
      })
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Abbrechen" })
    );

    expect(
      screen.queryByRole("dialog", { name: "Mitglied löschen: Alice" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(saved).toHaveLength(0);
  });

  it("zeigt einen Fehler beim Speichern und behält das Mitglied", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={deletionSeason()}
        deleteError="Speichern fehlgeschlagen"
      />
    );

    await user.click(screen.getByRole("button", { name: "Alice löschen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied löschen: Alice"
    });

    await user.click(
      within(dialog).getByRole("radio", {
        name: /Mitglied und alle Highlights löschen/
      })
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Mitglied löschen" })
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Speichern fehlgeschlagen"
    );
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
  });

  it("löscht auch ein archiviertes Mitglied endgültig", async () => {
    const user = userEvent.setup();
    const season = archiveMember(baseSeason(), 2, "B");
    render(<Harness initial={season} />);

    await user.click(screen.getByRole("button", { name: "Bob löschen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied löschen: Bob"
    });

    await user.click(
      within(dialog).getByRole("radio", {
        name: /Mitglied und alle Highlights löschen/
      })
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Mitglied löschen" })
    );

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Option B · archiviert am/)
    ).not.toBeInTheDocument();
  });
});
