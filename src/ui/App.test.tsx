import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ProfileDialogAdapter } from "../application/profileDialogs";
import { createRecentProfileStore } from "../application/recentProfiles";
import { createSeason, createTeamProfile, type Season } from "../domain";
import { MemoryGateway } from "../test/memoryGateway";
import App from "../App";

function dialogs(
  overrides: Partial<ProfileDialogAdapter> = {}
): ProfileDialogAdapter {
  return {
    saveProfileFile: vi.fn(async () => null),
    openProfileFile: vi.fn(async () => null),
    confirmOverwrite: vi.fn(async () => false),
    ...overrides
  };
}

function seasonWithName(profileName: string, seasonLabel: string | null): Season {
  return createSeason(createTeamProfile({ profileName, seasonLabel }));
}

async function createProfile(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  seasonLabel?: string
) {
  await user.click(screen.getByRole("button", { name: /Neue Mannschaft/ }));
  await user.type(screen.getByLabelText(/Profilname/), name);
  if (seasonLabel) {
    await user.type(screen.getByLabelText(/Saisonbezeichnung/), seasonLabel);
  }
  await user.click(screen.getByRole("button", { name: "Mannschaft anlegen" }));
  await screen.findByRole("navigation", { name: "Hauptnavigation" });
}

describe("App – Profilverwaltung mit nativer Dateiauswahl", () => {
  it("zeigt die Profil-Startansicht mit beiden Einstiegen", () => {
    render(<App gateway={new MemoryGateway()} dialogs={dialogs()} />);

    expect(
      screen.getByRole("heading", { name: "Mannschaft verwalten" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Neue Mannschaft/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    ).toBeInTheDocument();
  });

  it("legt eine neue .hkc-Datei an und zeigt Profilname und Saison", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/DC Testmannschaft.hkc")
    });

    render(<App gateway={gateway} dialogs={adapter} />);
    await createProfile(user, "DC Testmannschaft", "2026/27");

    expect(await screen.findByText("DC Testmannschaft")).toBeInTheDocument();
    expect(screen.getByText("2026/27")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Gesamtübersicht" })
    ).toBeInTheDocument();
    expect(gateway.seasons.has("/tmp/DC Testmannschaft.hkc")).toBe(true);
  });

  it("bleibt bei abgebrochener Speichern-Auswahl auf der Startansicht", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    const adapter = dialogs({ saveProfileFile: vi.fn(async () => null) });

    render(<App gateway={gateway} dialogs={adapter} />);

    await user.click(screen.getByRole("button", { name: /Neue Mannschaft/ }));
    await user.type(screen.getByLabelText(/Profilname/), "Abgebrochen");
    await user.click(
      screen.getByRole("button", { name: "Mannschaft anlegen" })
    );

    await waitFor(() => expect(adapter.saveProfileFile).toHaveBeenCalled());
    expect(
      screen.queryByRole("navigation", { name: "Hauptnavigation" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Neue Mannschaft" })
    ).toBeInTheDocument();
    expect(gateway.createCalls).toHaveLength(0);
  });

  it("öffnet eine bestehende .hkc-Datei und lädt deren Daten", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    gateway.seed("/tmp/bestand.hkc", seasonWithName("DC Bestand", "2025/26"));
    const adapter = dialogs({
      openProfileFile: vi.fn(async () => "/tmp/bestand.hkc")
    });

    render(<App gateway={gateway} dialogs={adapter} />);
    await user.click(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    );

    expect(
      await screen.findByRole("navigation", { name: "Hauptnavigation" })
    ).toBeInTheDocument();
    expect(await screen.findByText("DC Bestand")).toBeInTheDocument();
    expect(screen.getByText("2025/26")).toBeInTheDocument();
  });

  it("zeigt bei einer ungültigen Datei eine verständliche Fehlermeldung", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    const adapter = dialogs({
      openProfileFile: vi.fn(async () => "/tmp/fehlt.hkc")
    });

    render(<App gateway={gateway} dialogs={adapter} />);
    await user.click(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /wurde nicht gefunden/
    );
    expect(
      screen.queryByRole("navigation", { name: "Hauptnavigation" })
    ).not.toBeInTheDocument();
  });

  it("ersetzt eine vorhandene Datei nur nach Bestätigung", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    gateway.seed("/tmp/vorhanden.hkc", seasonWithName("Altes Profil", "2024/25"));
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/vorhanden.hkc"),
      confirmOverwrite: vi.fn(async () => false)
    });

    render(<App gateway={gateway} dialogs={adapter} />);
    await user.click(screen.getByRole("button", { name: /Neue Mannschaft/ }));
    await user.type(screen.getByLabelText(/Profilname/), "Neues Profil");
    await user.click(
      screen.getByRole("button", { name: "Mannschaft anlegen" })
    );

    await waitFor(() => expect(adapter.confirmOverwrite).toHaveBeenCalled());
    expect(
      screen.queryByRole("navigation", { name: "Hauptnavigation" })
    ).not.toBeInTheDocument();
    expect(
      gateway.seasons.get("/tmp/vorhanden.hkc")?.profile.profileName
    ).toBe("Altes Profil");
  });

  it("schließt das bisherige Profil und öffnet ein anderes", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    gateway.seed("/tmp/zweite.hkc", seasonWithName("DC Zweite", "2025/26"));
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/erste.hkc"),
      openProfileFile: vi.fn(async () => "/tmp/zweite.hkc")
    });

    render(<App gateway={gateway} dialogs={adapter} />);
    await createProfile(user, "DC Erste", "2026/27");

    await user.click(screen.getByRole("button", { name: "Profil wechseln" }));
    await screen.findByRole("heading", { name: "Mannschaft verwalten" });
    expect(gateway.openPath).toBeNull();

    await user.click(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    );

    expect(await screen.findByText("DC Zweite")).toBeInTheDocument();
    expect(screen.getByText("2025/26")).toBeInTheDocument();
    expect(gateway.seasons.has("/tmp/erste.hkc")).toBe(true);
  });

  it("merkt ein geschlossenes Profil und öffnet es aus der Verlaufsliste", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    const recentProfileStore = createRecentProfileStore(null);
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/verlauf.hkc")
    });

    render(
      <App
        gateway={gateway}
        dialogs={adapter}
        recentProfileStore={recentProfileStore}
      />
    );
    await createProfile(user, "DC Verlauf", "2026/27");

    await user.click(screen.getByRole("button", { name: "Profil wechseln" }));
    await screen.findByRole("heading", { name: "Mannschaft verwalten" });

    expect(screen.getByText("/tmp/verlauf.hkc")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /DC Verlauf/ })
    );

    await screen.findByRole("navigation", { name: "Hauptnavigation" });
    expect(gateway.openCalls).toContain("/tmp/verlauf.hkc");
  });

  it("behält Mitglieder und Preisregeln nach Schließen und erneutem Öffnen", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    const path = "/tmp/dauerhaft.hkc";
    const createAdapter = dialogs({
      saveProfileFile: vi.fn(async () => path)
    });

    const first = render(<App gateway={gateway} dialogs={createAdapter} />);
    await createProfile(user, "DC Dauerhaft", "2026/27");

    await user.click(screen.getByRole("button", { name: "Mitglieder" }));
    await user.click(
      screen.getByRole("button", { name: "Mitglied hinzufügen" })
    );
    const memberDialog = screen.getByRole("dialog", {
      name: "Mitglied hinzufügen"
    });
    await user.type(within(memberDialog).getByLabelText(/Name/), "Alice");
    await user.click(
      within(memberDialog).getByRole("button", { name: "Mitglied hinzufügen" })
    );
    expect(await screen.findByText("Alice")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Preisliste" }));
    await user.click(screen.getByRole("button", { name: "Regel hinzufügen" }));
    const ruleDialog = screen.getByRole("dialog", {
      name: "Regel hinzufügen: Highscore"
    });
    await user.type(within(ruleDialog).getByLabelText(/Bereich von/), "171");
    await user.type(within(ruleDialog).getByLabelText(/Bereich bis/), "180");
    await user.type(
      within(ruleDialog).getByLabelText(/Preis pro beitragspflichtigem Mitglied/),
      "0,50"
    );
    await user.click(
      within(ruleDialog).getByRole("button", { name: "Regel hinzufügen" })
    );
    expect(await screen.findByText("171–180")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spieltage" }));
    await user.click(
      screen.getAllByRole("button", { name: "Spieltag erstellen" })[0]
    );
    const gameDayDialog = screen.getByRole("dialog", {
      name: "Spieltag erstellen"
    });
    await user.type(
      within(gameDayDialog).getByLabelText(/Name/),
      "Spieltag 1"
    );
    await user.click(
      within(gameDayDialog).getByRole("button", { name: "Spieltag erstellen" })
    );
    await screen.findByRole("heading", { level: 1, name: "Spieltag 1" });

    await user.click(
      screen.getByRole("button", { name: "Highlight hinzufügen" })
    );
    const highlightDialog = screen.getByRole("dialog", {
      name: "Highlight hinzufügen"
    });
    await user.type(within(highlightDialog).getByLabelText(/Wert/), "180");
    await user.selectOptions(
      within(highlightDialog).getByLabelText(/^Werfer/),
      "Alice"
    );
    await user.click(
      within(highlightDialog).getByRole("button", {
        name: "Highlight hinzufügen"
      })
    );
    expect(
      await screen.findByText(/Highscore 171–180 · 0,50 €/)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Profil wechseln" }));
    await screen.findByRole("heading", { name: "Mannschaft verwalten" });
    first.unmount();

    const openAdapter = dialogs({
      openProfileFile: vi.fn(async () => path)
    });
    render(<App gateway={gateway} dialogs={openAdapter} />);
    await user.click(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    );
    await screen.findByRole("navigation", { name: "Hauptnavigation" });

    await user.click(screen.getByRole("button", { name: "Mitglieder" }));
    expect(await screen.findByText("Alice")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Preisliste" }));
    expect(await screen.findByText("171–180")).toBeInTheDocument();
    expect(screen.getByText("0,50 €")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spieltage" }));
    const gameDayRow = (await screen.findByText("Spieltag 1")).closest("tr");
    expect(gameDayRow).not.toBeNull();
    await user.click(
      within(gameDayRow as HTMLElement).getByRole("button", {
        name: "Öffnen"
      })
    );
    const eventRow = (
      await screen.findByText(/Highscore 171–180 · 0,50 €/)
    ).closest("tr");
    expect(eventRow).not.toBeNull();
    expect(
      within(eventRow as HTMLElement).getByText("Alice")
    ).toBeInTheDocument();
  });

  it("behält den umbenannten Profilnamen nach Schließen und erneutem Öffnen", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    const recentProfileStore = createRecentProfileStore(null);
    const path = "/tmp/umbenannt.hkc";
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => path)
    });

    const first = render(
      <App
        gateway={gateway}
        dialogs={adapter}
        recentProfileStore={recentProfileStore}
      />
    );
    await createProfile(user, "DC Alt", "2026/27");

    await user.click(
      screen.getByRole("button", { name: "Mannschaft umbenennen" })
    );
    const renameDialog = screen.getByRole("dialog", {
      name: "Mannschaft umbenennen"
    });
    const input = within(renameDialog).getByLabelText("Mannschaftsname");
    await user.clear(input);
    await user.type(input, "DC Neu");
    await user.click(
      within(renameDialog).getByRole("button", { name: "Umbenennen" })
    );

    expect(await screen.findByText("DC Neu")).toBeInTheDocument();
    expect(screen.getByText("2026/27")).toBeInTheDocument();
    expect(gateway.seasons.get(path)?.profile.profileName).toBe("DC Neu");
    expect(gateway.seasons.get(path)?.profile.seasonLabel).toBe("2026/27");

    await user.click(screen.getByRole("button", { name: "Profil wechseln" }));
    await screen.findByRole("heading", { name: "Mannschaft verwalten" });

    // Die Verlaufsliste übernimmt den neuen Namen, der Pfad bleibt gleich.
    expect(
      await screen.findByRole("button", { name: /DC Neu/ })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /DC Alt/ })
    ).not.toBeInTheDocument();
    expect(screen.getByText(path)).toBeInTheDocument();

    first.unmount();

    const openAdapter = dialogs({
      openProfileFile: vi.fn(async () => path)
    });
    render(
      <App
        gateway={gateway}
        dialogs={openAdapter}
        recentProfileStore={recentProfileStore}
      />
    );
    await user.click(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    );
    await screen.findByRole("navigation", { name: "Hauptnavigation" });

    expect(await screen.findByText("DC Neu")).toBeInTheDocument();
    expect(screen.getByText("2026/27")).toBeInTheDocument();
    expect(screen.queryByText("DC Alt")).not.toBeInTheDocument();
  });

  it("wechselt zwischen den vier Hauptseiten", async () => {
    const user = userEvent.setup();
    const gateway = new MemoryGateway();
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/navigation.hkc")
    });

    render(<App gateway={gateway} dialogs={adapter} />);
    await createProfile(user, "DC Navigation");

    await user.click(screen.getByRole("button", { name: "Mitglieder" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Mitglieder" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Preisliste" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Preisliste" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spieltage" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Spieltage" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Gesamtübersicht" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Gesamtübersicht" })
    ).toBeInTheDocument();
  });
});
