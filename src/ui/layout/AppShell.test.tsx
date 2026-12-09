import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  applyRuleDeletion,
  createSeason,
  createTeamProfile,
  deleteGameDay as deleteGameDayDomain,
  type Season
} from "../../domain";
import { initializeTheme, THEME_STORAGE_KEY } from "../theme";
import {
  ProfileSession,
  type CreateProfileRequest,
  type DeletePriceRuleRequest,
  type ProfileGateway,
  type ProfileInfo,
  type RuleDeletionOutcome
} from "../../application/profile";
import { AppShell } from "./AppShell";

function makeInfo(): ProfileInfo {
  return {
    path: "/tmp/test.hkc",
    meta: {
      applicationId: "de.highlightkasse.hkc",
      schemaVersion: 1,
      appVersion: "0.1.0",
      createdAt: "2026-09-01T10:00:00.000Z"
    },
    profileName: "Testmannschaft",
    seasonLabel: "2026/27"
  };
}

class MemoryGateway implements ProfileGateway {
  saved: Season[] = [];
  deletedPriceRuleCalls: DeletePriceRuleRequest[] = [];

  constructor(
    public season: Season,
    public info: ProfileInfo = makeInfo()
  ) {}

  async createProfile(request: CreateProfileRequest): Promise<ProfileInfo> {
    throw new Error(`Nicht verwendet: ${request.path}`);
  }

  async openProfile(path: string): Promise<ProfileInfo> {
    this.info = { ...this.info, path };
    return this.info;
  }

  async switchProfile(path: string): Promise<ProfileInfo> {
    return this.openProfile(path);
  }

  async closeProfile(): Promise<void> {
    // kein persistenter Zustand im Test
  }

  async profileInfo(): Promise<ProfileInfo | null> {
    return this.info;
  }

  async loadSeason(): Promise<Season> {
    return this.season;
  }

  async saveSeason(next: Season): Promise<void> {
    this.saved.push(next);
    this.season = next;
  }

  async deleteGameDay(gameDayId: number): Promise<void> {
    this.season = deleteGameDayDomain(this.season, gameDayId);
  }

  async deletePriceRule(
    request: DeletePriceRuleRequest
  ): Promise<RuleDeletionOutcome> {
    this.deletedPriceRuleCalls.push(request);
    const result = applyRuleDeletion(
      this.season.priceRules,
      this.season.highlights,
      request.ruleId,
      request.strategy
    );
    this.season = {
      ...this.season,
      priceRules: result.rules,
      highlights: result.highlights
    };
    return {
      affectedHighlightIds: result.affectedHighlightIds,
      deletedHighlightIds: result.deletedHighlightIds
    };
  }
}

class FailingSaveGateway extends MemoryGateway {
  async saveSeason(): Promise<void> {
    throw new Error("Datenträger nicht verfügbar");
  }
}

function emptySeason(): Season {
  return createSeason(
    createTeamProfile({
      profileName: "Testmannschaft",
      seasonLabel: "2026/27"
    })
  );
}

describe("AppShell – Persistenzanbindung", () => {
  it("speichert ein neues Mitglied sofort über die ProfileSession", async () => {
    const gateway = new MemoryGateway(emptySeason());
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(screen.getByRole("button", { name: "Mitglieder" }));
    await user.click(
      screen.getByRole("button", { name: "Mitglied hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Mitglied hinzufügen"
    });
    await user.type(within(dialog).getByLabelText(/Name/), "Alice");
    await user.click(
      within(dialog).getByRole("button", { name: "Mitglied hinzufügen" })
    );

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0].members.map((member) => member.displayName)).toEqual([
      "Alice"
    ]);
    expect(screen.getByRole("status")).toHaveTextContent("Gespeichert");
  });

  it("speichert eine neue Preisregel sofort über die ProfileSession", async () => {
    const gateway = new MemoryGateway(emptySeason());
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(screen.getByRole("button", { name: "Preisliste" }));
    await user.click(screen.getByRole("button", { name: "Regel hinzufügen" }));
    const dialog = screen.getByRole("dialog", {
      name: "Regel hinzufügen: Highscore"
    });
    await user.type(within(dialog).getByLabelText(/Bereich von/), "171");
    await user.type(within(dialog).getByLabelText(/Bereich bis/), "180");
    await user.type(
      within(dialog).getByLabelText(/Preis pro beitragspflichtigem Mitglied/),
      "0,50"
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Regel hinzufügen" })
    );

    expect(await screen.findByText("171–180")).toBeInTheDocument();
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0].priceRules).toHaveLength(1);
    expect(gateway.saved[0].priceRules[0].pricePerPayerCents).toBe(50);
  });

  it("speichert Spieltag und Highlight sofort und löscht den Spieltag über die ProfileSession", async () => {
    let season = emptySeason();
    season = addMember(season, { id: 1, displayName: "Alice" });
    season = addMember(season, { id: 2, displayName: "Bob" });
    season = addPriceRule(season, {
      id: 1,
      category: "shortleg",
      rangeMin: 15,
      rangeMax: 17,
      pricePerPayerCents: 50
    });

    const gateway = new MemoryGateway(season);
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(screen.getByRole("button", { name: "Spieltage" }));
    await user.click(
      screen.getAllByRole("button", { name: "Spieltag erstellen" })[0]
    );
    const createDialog = screen.getByRole("dialog", {
      name: "Spieltag erstellen"
    });
    await user.type(within(createDialog).getByLabelText(/Name/), "Spieltag 1");
    await user.click(
      within(createDialog).getByRole("button", { name: "Spieltag erstellen" })
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Spieltag 1" })
    ).toBeInTheDocument();
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.season.gameDays).toHaveLength(1);
    expect(gateway.season.gameDayMembers).toHaveLength(2);

    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const highlightDialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.selectOptions(
      within(highlightDialog).getByLabelText(/Kategorie/),
      "shortleg"
    );
    await user.type(within(highlightDialog).getByLabelText(/Wert/), "17");
    await user.selectOptions(
      within(highlightDialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    await user.click(
      within(highlightDialog).getByRole("button", {
        name: "Highlight hinzufügen"
      })
    );

    expect(await screen.findByText(/15–17 · 0,50 €/)).toBeInTheDocument();
    expect(gateway.saved).toHaveLength(2);
    expect(gateway.season.highlights).toHaveLength(1);
    expect(gateway.season.highlights[0].ruleId).toBe(1);

    await user.click(screen.getByRole("button", { name: "Spieltag löschen" }));
    const deleteDialog = screen.getByRole("dialog", {
      name: "Spieltag löschen: Spieltag 1"
    });
    await user.click(
      within(deleteDialog).getByRole("checkbox", {
        name: /endgültig gelöscht/
      })
    );
    await user.click(
      within(deleteDialog).getByRole("button", { name: "Endgültig löschen" })
    );

    expect(
      await screen.findByRole("heading", { name: "Noch keine Spieltage" })
    ).toBeInTheDocument();
    expect(gateway.season.gameDays).toHaveLength(0);
    expect(gateway.season.gameDayMembers).toHaveLength(0);
    expect(gateway.season.highlights).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("Gespeichert");
  });

  it("speichert mehrere Highlights aus der Anzahl-Eingabe über die ProfileSession", async () => {
    let season = emptySeason();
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

    const gateway = new MemoryGateway(season);
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(screen.getByRole("button", { name: "Spieltage" }));
    const gameDayRow = screen.getByText("Spieltag 1").closest("tr");
    expect(gameDayRow).not.toBeNull();
    await user.click(
      within(gameDayRow as HTMLElement).getByRole("button", {
        name: "Öffnen"
      })
    );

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
      await screen.findAllByRole("button", {
        name: /Highlight \d+ bearbeiten/
      })
    ).toHaveLength(2);
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.season.highlights).toHaveLength(2);
    expect(
      new Set(gateway.season.highlights.map((highlight) => highlight.id)).size
    ).toBe(2);
    expect(
      gateway.season.highlights.every(
        (highlight) =>
          highlight.category === "shortleg" &&
          highlight.eventType === "single" &&
          highlight.numericValue === 17 &&
          highlight.ruleId === 1
      )
    ).toBe(true);
  });

  it("speichert die Beitragspflicht je Spieltag über die ProfileSession und behält sie beim erneuten Öffnen", async () => {
    let season = emptySeason();
    season = addMember(season, { id: 1, displayName: "Alice" });
    season = addMember(season, { id: 2, displayName: "Bob" });
    season = addMember(season, { id: 3, displayName: "Carla" });
    season = addGameDay(season, { id: 1, name: "Spieltag 1" });

    const gateway = new MemoryGateway(season);
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(screen.getByRole("button", { name: "Spieltage" }));
    const gameDayRow = screen.getByText("Spieltag 1").closest("tr");
    expect(gameDayRow).not.toBeNull();
    await user.click(
      within(gameDayRow as HTMLElement).getByRole("button", {
        name: "Öffnen"
      })
    );

    const liabilityPanel = () => {
      const heading = screen.getByRole("heading", {
        name: "Beitragspflicht an diesem Spieltag"
      });
      return heading.closest("section") as HTMLElement;
    };

    const bob = within(liabilityPanel()).getByRole("checkbox", {
      name: /Bob/
    });
    expect(bob).toBeChecked();
    await user.click(bob);

    await waitFor(() => expect(gateway.saved).toHaveLength(1));
    expect(
      gateway.season.gameDayMembers.find(
        (snapshot) =>
          snapshot.gameDayId === 1 && snapshot.memberId === 2
      )?.isLiable
    ).toBe(false);

    await user.click(
      screen.getByRole("button", { name: "← Zur Spieltagsübersicht" })
    );
    const reopenedRow = screen.getByText("Spieltag 1").closest("tr");
    expect(reopenedRow).not.toBeNull();
    await user.click(
      within(reopenedRow as HTMLElement).getByRole("button", {
        name: "Öffnen"
      })
    );
    expect(
      within(liabilityPanel()).getByRole("checkbox", { name: /Bob/ })
    ).not.toBeChecked();

    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    expect(
      within(within(dialog).getByLabelText(/^Werfer/)).getByRole("option", {
        name: "Bob"
      })
    ).toBeInTheDocument();
  });

  it("löscht eine Preisregel transaktional über die ProfileSession", async () => {
    let season = emptySeason();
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

    const gateway = new MemoryGateway(season);
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(screen.getByRole("button", { name: "Preisliste" }));
    await user.click(screen.getByRole("tab", { name: "Shortleg" }));
    await user.click(
      screen.getByRole("button", { name: "Regel Shortleg 15–17 löschen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Preisregel löschen: Shortleg 15–17"
    });
    await user.click(
      within(dialog).getByRole("button", { name: "Regel löschen" })
    );

    expect(
      await screen.findByText(/1 Highlight ist keiner gültigen Preisregel/)
    ).toBeInTheDocument();
    expect(gateway.deletedPriceRuleCalls).toHaveLength(1);
    expect(gateway.deletedPriceRuleCalls[0].strategy).toBe("keep-highlights");
    expect(gateway.season.priceRules).toHaveLength(0);
    expect(gateway.season.highlights).toHaveLength(1);
    expect(gateway.season.highlights[0].ruleId).toBeNull();
  });

  it("wendet beide Themes auf Shell, Seiten und Dialoge an", async () => {
    window.localStorage.clear();
    initializeTheme();
    const gateway = new MemoryGateway(emptySeason());
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    expect(document.documentElement).toHaveAttribute("data-theme", "light");

    await user.click(screen.getByRole("button", { name: "Mitglieder" }));
    await user.click(
      screen.getByRole("button", { name: "Mitglied hinzufügen" })
    );
    const lightDialog = screen.getByRole("dialog", {
      name: "Mitglied hinzufügen"
    });
    expect(lightDialog).toBeInTheDocument();
    await user.click(
      within(lightDialog).getByRole("button", { name: "Abbrechen" })
    );

    await user.click(
      screen.getByRole("button", { name: "Dark Mode aktivieren" })
    );
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    await user.click(screen.getByRole("button", { name: "Preisliste" }));
    await user.click(screen.getByRole("button", { name: "Regel hinzufügen" }));
    const darkDialog = screen.getByRole("dialog", {
      name: "Regel hinzufügen: Highscore"
    });
    expect(darkDialog).toBeInTheDocument();
    await user.click(
      within(darkDialog).getByRole("button", { name: "Abbrechen" })
    );

    await user.click(
      screen.getByRole("button", { name: "Light Mode aktivieren" })
    );
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("benennt die Mannschaft über die Kopfzeile um und speichert sofort", async () => {
    const gateway = new MemoryGateway(emptySeason());
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();
    const renamed: Array<[string, string | null]> = [];

    render(
      <AppShell
        session={session}
        onCloseProfile={() => undefined}
        onProfileRenamed={(name, label) => renamed.push([name, label])}
      />
    );

    await user.click(
      screen.getByRole("button", { name: "Mannschaft umbenennen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Mannschaft umbenennen"
    });
    const input = within(dialog).getByLabelText("Mannschaftsname");
    expect(input).toHaveValue("Testmannschaft");

    await user.clear(input);
    await user.type(input, "Neue Mannschaft");
    await user.click(
      within(dialog).getByRole("button", { name: "Umbenennen" })
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Mannschaft umbenennen" })
      ).not.toBeInTheDocument()
    );

    expect(screen.getByText("Neue Mannschaft")).toBeInTheDocument();
    expect(screen.getByText("2026/27")).toBeInTheDocument();
    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0].profile.profileName).toBe("Neue Mannschaft");
    expect(gateway.season.profile.profileName).toBe("Neue Mannschaft");
    expect(gateway.season.profile.seasonLabel).toBe("2026/27");
    expect(renamed).toEqual([["Neue Mannschaft", "2026/27"]]);
    expect(screen.getByRole("status")).toHaveTextContent("Gespeichert");
  });

  it("verhindert das Speichern eines leeren Mannschaftsnamens", async () => {
    const gateway = new MemoryGateway(emptySeason());
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(
      screen.getByRole("button", { name: "Mannschaft umbenennen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Mannschaft umbenennen"
    });
    const input = within(dialog).getByLabelText("Mannschaftsname");

    await user.clear(input);
    await user.click(
      within(dialog).getByRole("button", { name: "Umbenennen" })
    );

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Der Profilname ist Pflicht."
    );
    expect(gateway.saved).toHaveLength(0);
    expect(screen.getByText("Testmannschaft")).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Mannschaft umbenennen" })
    ).toBeInTheDocument();
  });

  it("zeigt bei einem Speicherfehler weiterhin den bisherigen Namen", async () => {
    const gateway = new FailingSaveGateway(emptySeason());
    const session = await ProfileSession.open(gateway, "/tmp/test.hkc");
    const user = userEvent.setup();

    render(<AppShell session={session} onCloseProfile={() => undefined} />);

    await user.click(
      screen.getByRole("button", { name: "Mannschaft umbenennen" })
    );
    const dialog = screen.getByRole("dialog", {
      name: "Mannschaft umbenennen"
    });
    const input = within(dialog).getByLabelText("Mannschaftsname");

    await user.clear(input);
    await user.type(input, "Nicht gespeichert");
    await user.click(
      within(dialog).getByRole("button", { name: "Umbenennen" })
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Datenträger nicht verfügbar"
    );
    expect(gateway.season.profile.profileName).toBe("Testmannschaft");
    expect(screen.getByText("Testmannschaft")).toBeInTheDocument();
    expect(screen.queryByText("Nicht gespeichert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Speichern fehlgeschlagen"
    );
  });
});
