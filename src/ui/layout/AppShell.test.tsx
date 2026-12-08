import { render, screen, within } from "@testing-library/react";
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
});
