import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StartView } from "./StartView";

function renderStart(
  overrides: Partial<{
    onCreateProfile: (profile: {
      name: string;
      seasonLabel: string | null;
    }) => Promise<boolean>;
    onOpenProfile: () => void | Promise<void>;
    error: string | null;
  }> = {}
) {
  const onCreateProfile = vi.fn(async () => true);
  const onOpenProfile = vi.fn();
  const props = {
    onCreateProfile,
    onOpenProfile,
    ...overrides
  };
  render(<StartView {...props} />);
  return {
    onCreateProfile: props.onCreateProfile,
    onOpenProfile: props.onOpenProfile
  };
}

describe("StartView", () => {
  it("zeigt Haupttitel und Untertitel der Startansicht", () => {
    renderStart();

    expect(screen.getByText("Highlightkasse")).toHaveClass("brand__name");
    expect(screen.getByText("Premium App")).toHaveClass("brand__subtitle");
    expect(
      screen.queryByText("Darts-Highlightkasse für eine Liga-Saison")
    ).not.toBeInTheDocument();
  });

  it("zeigt beide Profil-Einstiege", () => {
    renderStart();

    expect(
      screen.getByRole("button", { name: /Neue Mannschaft/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    ).toBeInTheDocument();
  });

  it("verlangt einen Profilnamen und übergibt das neue Profil", async () => {
    const user = userEvent.setup();
    const { onCreateProfile } = renderStart();

    await user.click(screen.getByRole("button", { name: /Neue Mannschaft/ }));
    expect(
      screen.getByRole("dialog", { name: "Neue Mannschaft" })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Mannschaft anlegen" })
    );
    expect(onCreateProfile).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Profilname/), "  DC Beispiel  ");
    await user.type(screen.getByLabelText(/Saisonbezeichnung/), " 2026/27 ");
    await user.click(
      screen.getByRole("button", { name: "Mannschaft anlegen" })
    );

    await waitFor(() =>
      expect(onCreateProfile).toHaveBeenCalledWith({
        name: "DC Beispiel",
        seasonLabel: "2026/27"
      })
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("lässt den Dialog bei Abbruch oder Fehler geöffnet", async () => {
    const user = userEvent.setup();
    const { onCreateProfile } = renderStart({
      onCreateProfile: vi.fn(async () => false)
    });

    await user.click(screen.getByRole("button", { name: /Neue Mannschaft/ }));
    await user.type(screen.getByLabelText(/Profilname/), "DC Beispiel");
    await user.click(
      screen.getByRole("button", { name: "Mannschaft anlegen" })
    );

    await waitFor(() => expect(onCreateProfile).toHaveBeenCalled());
    expect(
      screen.getByRole("dialog", { name: "Neue Mannschaft" })
    ).toBeInTheDocument();
  });

  it("öffnet die native Dateiauswahl ohne Zwischendialog", async () => {
    const user = userEvent.setup();
    const { onOpenProfile } = renderStart();

    await user.click(
      screen.getByRole("button", { name: /Bestehende Mannschaft öffnen/ })
    );

    expect(onOpenProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("zeigt einen Fehler auf der Startansicht", () => {
    renderStart({ error: "Die Profildatei ist beschädigt." });

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent("Die Profildatei ist beschädigt.");
  });

  it("öffnet ein zuletzt verwendetes Profil direkt", async () => {
    const user = userEvent.setup();
    const onOpenRecentProfile = vi.fn();
    render(
      <StartView
        onCreateProfile={vi.fn(async () => true)}
        onOpenProfile={vi.fn()}
        onOpenRecentProfile={onOpenRecentProfile}
        recentProfiles={[
          {
            path: "/tmp/verlauf.hkc",
            profileName: "DC Verlauf",
            seasonLabel: "2026/27",
            lastOpenedAt: "2026-12-05T12:00:00.000Z"
          }
        ]}
      />
    );

    await user.click(screen.getByRole("button", { name: /DC Verlauf/ }));
    expect(onOpenRecentProfile).toHaveBeenCalledWith("/tmp/verlauf.hkc");
  });
});
