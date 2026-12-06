import { describe, expect, it, vi } from "vitest";
import type { ProfileDialogAdapter } from "../profileDialogs";
import {
  createProfileWithDialog,
  defaultProfileFileName,
  ensureHkcExtension,
  openProfileWithDialog
} from "../profileWorkflow";
import { MemoryGateway } from "../../test/memoryGateway";
import { createSeason, createTeamProfile } from "../../domain";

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

function seasonWithName(profileName: string, seasonLabel: string | null) {
  return createSeason(
    createTeamProfile({ profileName, seasonLabel })
  );
}

describe("Profil-Ablauf mit nativen Dialogen", () => {
  it("legt eine Datei an und ergänzt die .hkc-Endung", async () => {
    const gateway = new MemoryGateway();
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/DC Musterstadt")
    });

    const session = await createProfileWithDialog(gateway, adapter, {
      name: "DC Musterstadt",
      seasonLabel: "2026/27"
    });

    expect(session).not.toBeNull();
    expect(session?.info.path).toBe("/tmp/DC Musterstadt.hkc");
    expect(gateway.seasons.has("/tmp/DC Musterstadt.hkc")).toBe(true);
    expect(session?.season.profile.profileName).toBe("DC Musterstadt");
    expect(session?.season.profile.seasonLabel).toBe("2026/27");
  });

  it("bricht ohne Datei und ohne Anlage ab", async () => {
    const gateway = new MemoryGateway();
    const adapter = dialogs({ saveProfileFile: vi.fn(async () => null) });

    const session = await createProfileWithDialog(gateway, adapter, {
      name: "Abgebrochen",
      seasonLabel: null
    });

    expect(session).toBeNull();
    expect(gateway.createCalls).toHaveLength(0);
  });

  it("öffnet eine vorhandene Datei", async () => {
    const gateway = new MemoryGateway();
    gateway.seed(
      "/tmp/bestand.hkc",
      seasonWithName("DC Bestand", "2025/26")
    );
    const adapter = dialogs({
      openProfileFile: vi.fn(async () => "/tmp/bestand.hkc")
    });

    const session = await openProfileWithDialog(gateway, adapter);

    expect(session?.info.profileName).toBe("DC Bestand");
    expect(session?.season.profile.seasonLabel).toBe("2025/26");
    expect(gateway.openCalls).toEqual(["/tmp/bestand.hkc"]);
  });

  it("bricht das Öffnen ohne Auswahl ab", async () => {
    const gateway = new MemoryGateway();
    const adapter = dialogs({ openProfileFile: vi.fn(async () => null) });

    const session = await openProfileWithDialog(gateway, adapter);

    expect(session).toBeNull();
    expect(gateway.openCalls).toHaveLength(0);
  });

  it("überschreibt eine vorhandene Datei nur nach Bestätigung", async () => {
    const gateway = new MemoryGateway();
    gateway.seed(
      "/tmp/vorhanden.hkc",
      seasonWithName("Altes Profil", "2024/25")
    );
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/vorhanden.hkc"),
      confirmOverwrite: vi.fn(async () => true)
    });

    const session = await createProfileWithDialog(gateway, adapter, {
      name: "Neues Profil",
      seasonLabel: "2026/27"
    });

    expect(adapter.confirmOverwrite).toHaveBeenCalledWith(
      "/tmp/vorhanden.hkc"
    );
    expect(gateway.createCalls).toHaveLength(2);
    expect(gateway.createCalls[0].overwrite).toBeUndefined();
    expect(gateway.createCalls[1].overwrite).toBe(true);
    expect(session?.season.profile.profileName).toBe("Neues Profil");
    expect(
      gateway.seasons.get("/tmp/vorhanden.hkc")?.profile.profileName
    ).toBe("Neues Profil");
  });

  it("lässt eine vorhandene Datei bei abgelehnter Bestätigung unverändert", async () => {
    const gateway = new MemoryGateway();
    gateway.seed(
      "/tmp/vorhanden.hkc",
      seasonWithName("Altes Profil", "2024/25")
    );
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/vorhanden.hkc"),
      confirmOverwrite: vi.fn(async () => false)
    });

    const session = await createProfileWithDialog(gateway, adapter, {
      name: "Neues Profil",
      seasonLabel: null
    });

    expect(session).toBeNull();
    expect(gateway.createCalls).toHaveLength(1);
    expect(
      gateway.seasons.get("/tmp/vorhanden.hkc")?.profile.profileName
    ).toBe("Altes Profil");
  });

  it("reicht Fehler anderer Art unverändert weiter", async () => {
    const gateway = new MemoryGateway();
    vi.spyOn(gateway, "createProfile").mockRejectedValueOnce({
      code: "CORRUPT_PROFILE",
      message: "Die Profildatei ist beschädigt."
    });
    const adapter = dialogs({
      saveProfileFile: vi.fn(async () => "/tmp/defekt.hkc")
    });

    await expect(
      createProfileWithDialog(gateway, adapter, {
        name: "Defekt",
        seasonLabel: null
      })
    ).rejects.toMatchObject({ code: "CORRUPT_PROFILE" });
    expect(adapter.confirmOverwrite).not.toHaveBeenCalled();
  });

  it("baut sichere Dateinamen und ergänzt die Endung", () => {
    expect(defaultProfileFileName("DC Muster/Stadt")).toBe(
      "DC Muster_Stadt.hkc"
    );
    expect(defaultProfileFileName("   ")).toBe("Mannschaft.hkc");
    expect(ensureHkcExtension("/tmp/a.HKC")).toBe("/tmp/a.HKC");
    expect(ensureHkcExtension("/tmp/a")).toBe("/tmp/a.hkc");
  });

  it("bereinigt Windows-reservierte Namen und unzulässige Endungen", () => {
    expect(defaultProfileFileName("CON")).toBe("_CON.hkc");
    expect(defaultProfileFileName("lpt1")).toBe("_lpt1.hkc");
    expect(defaultProfileFileName("Mannschaft.")).toBe("Mannschaft.hkc");
    expect(defaultProfileFileName("Mannschaft   ")).toBe("Mannschaft.hkc");
    expect(defaultProfileFileName("..")).toBe("Mannschaft.hkc");
    expect(defaultProfileFileName("A".repeat(200))).toHaveLength(124);
  });
});
