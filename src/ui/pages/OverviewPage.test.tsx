import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDoubleShortleg,
  addGameDay,
  addMember,
  addPriceRule,
  addSingleHighlight,
  createSeason,
  createTeamProfile,
  type Season
} from "../../domain";
import type { PdfExportAdapter } from "../../application/pdfExport";
import { OverviewPage } from "./OverviewPage";

const pdfMocks = vi.hoisted(() => ({
  buildPdfReport: vi.fn(),
  renderPdfBytes: vi.fn()
}));

vi.mock("../../application/pdf/report", () => ({
  buildPdfReport: pdfMocks.buildPdfReport,
  renderPdfBytes: pdfMocks.renderPdfBytes
}));

function overviewSeason(): Season {
  let season = createSeason(
    createTeamProfile({
      profileName: "Testmannschaft",
      seasonLabel: "2026/27"
    })
  );
  season = addMember(season, { id: 1, displayName: "Hannes" });
  season = addMember(season, { id: 2, displayName: "Maurice" });
  season = addMember(season, { id: 3, displayName: "Nico" });
  season = addGameDay(season, { id: 1, name: "Spieltag 1", date: "2026-09-01" });
  season = addGameDay(season, {
    id: 2,
    name: "Spieltag 2",
    date: "2026-09-08",
    opponent: "Gäste",
    venueType: "home",
    startTime: "19:30"
  });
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
    pricePerPayerCents: 20
  });
  season = addPriceRule(season, {
    id: 3,
    category: "highfinish",
    rangeMin: 100,
    rangeMax: 129,
    pricePerPayerCents: 60
  });
  season = addSingleHighlight(season, {
    id: 1,
    gameDayId: 1,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: 1
  });
  season = addSingleHighlight(season, {
    id: 2,
    gameDayId: 1,
    category: "highscore",
    numericValue: 200,
    throwerMemberId: 1
  });
  season = addDoubleShortleg(season, {
    id: 3,
    gameDayId: 2,
    numericValue: 20,
    throwerMemberIds: [2, 3]
  });
  season = addSingleHighlight(season, {
    id: 4,
    gameDayId: 2,
    category: "highfinish",
    numericValue: 110,
    throwerMemberId: 3
  });
  return season;
}

function renderOverview(overrides: Partial<{
  season: Season;
  onOpenGameDay: (gameDayId: number) => void;
  onOpenPriceList: () => void;
  pdfExport: PdfExportAdapter;
}> = {}) {
  const save = vi.fn<PdfExportAdapter["save"]>();
  const props = {
    season: overrides.season ?? overviewSeason(),
    onOpenGameDay: overrides.onOpenGameDay ?? vi.fn(),
    onOpenPriceList: overrides.onOpenPriceList ?? vi.fn(),
    pdfExport: overrides.pdfExport ?? { save }
  };
  render(<OverviewPage {...props} />);
  return { ...props, save };
}

function filterCardValue(label: string): string {
  const labelElement = screen.getByText(label);
  const card = labelElement.closest(".summary-card");
  if (!card) {
    throw new Error(`Kennzahl „${label}“ nicht gefunden.`);
  }
  return card.textContent ?? "";
}

describe("Gesamtübersicht – Anzeige und Navigation", () => {
  beforeEach(() => {
    pdfMocks.buildPdfReport.mockReset();
    pdfMocks.renderPdfBytes.mockReset();
  });

  it("zeigt Saisonkennzahlen, Mitglieder-Soll und unvollständige Summen", () => {
    renderOverview();

    expect(screen.getByText("Gesamtübersicht")).toBeInTheDocument();
    expect(screen.getAllByText("Spieltage").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Highlights").length).toBeGreaterThan(0);
    expect(
      screen.getByText("1 Highlight hat keine gültige Preisregel.")
    ).toBeInTheDocument();

    const memberTable = screen.getByRole("table", {
      name: "Saisonweite Mitgliederabrechnung"
    });
    const hannesRow = within(memberTable).getByText("Hannes").closest("tr");
    expect(hannesRow).not.toBeNull();
    expect(hannesRow?.textContent).toContain("aktiv");
    expect(hannesRow?.textContent).toContain("2");

    const gameDayTable = screen.getByRole("table", {
      name: "Spieltagsübersicht"
    });
    expect(within(gameDayTable).getByText("Gäste")).toBeInTheDocument();
    expect(within(gameDayTable).getByText("Heim")).toBeInTheDocument();
    expect(within(gameDayTable).getByText("19:30")).toBeInTheDocument();
  });

  it("öffnet einen Spieltag aus der Übersicht und die Preisliste", async () => {
    const user = userEvent.setup();
    const onOpenGameDay = vi.fn();
    const onOpenPriceList = vi.fn();
    renderOverview({ onOpenGameDay, onOpenPriceList });

    await user.click(
      screen.getByRole("button", { name: "Spieltag 2 öffnen" })
    );
    expect(onOpenGameDay).toHaveBeenCalledWith(2);

    const gameDayTable = screen.getByRole("table", {
      name: "Spieltagsübersicht"
    });
    await user.click(within(gameDayTable).getByText("Spieltag 1"));
    expect(onOpenGameDay).toHaveBeenCalledWith(1);

    await user.click(
      screen.getByRole("button", { name: "Zur Preisliste" })
    );
    expect(onOpenPriceList).toHaveBeenCalledTimes(1);
  });

  it("filtert die Statistik nach Spieltag, Kategorie und Mitglied", async () => {
    const user = userEvent.setup();
    renderOverview();

    expect(filterCardValue("Highlights im Filter")).toContain("4");

    await user.selectOptions(screen.getByLabelText("Mitglied"), "1");
    expect(filterCardValue("Highlights im Filter")).toContain("2");
    expect(filterCardValue("Doppel-Shortlegs")).toContain("0");

    await user.selectOptions(screen.getByLabelText("Spieltag"), "1");
    expect(filterCardValue("Highlights im Filter")).toContain("2");

    await user.selectOptions(screen.getByLabelText("Kategorie"), "highscore");
    expect(filterCardValue("Highlights im Filter")).toContain("1");
    expect(filterCardValue("Doppel-Shortlegs")).toContain("0");
  });
});

describe("Gesamtübersicht – PDF-Exporte", () => {
  beforeEach(() => {
    pdfMocks.buildPdfReport.mockReset();
    pdfMocks.renderPdfBytes.mockReset();
    pdfMocks.buildPdfReport.mockImplementation(
      (_season: Season, kind: string) => ({
        kind,
        title: kind,
        fileName: `bericht-${kind}.pdf`,
        docDefinition: {}
      })
    );
    pdfMocks.renderPdfBytes.mockResolvedValue(
      new Uint8Array([0x25, 0x50, 0x44, 0x46])
    );
  });

  it("speichert die Gesamtabrechnung und meldet den Zielpfad", async () => {
    const user = userEvent.setup();
    const save = vi.fn<PdfExportAdapter["save"]>();
    save.mockResolvedValue("/tmp/bericht.pdf");
    renderOverview({ pdfExport: { save } });

    await user.click(
      screen.getByRole("button", {
        name: "Gesamtabrechnung exportieren"
      })
    );

    expect(
      await screen.findByText("PDF gespeichert: /tmp/bericht.pdf")
    ).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].fileName).toBe(
      "bericht-season-summary.pdf"
    );
    expect(save.mock.calls[0][0].bytes).toBeInstanceOf(Uint8Array);
  });

  it("exportiert einen einzelnen Spieltag über die Tabellenaktion", async () => {
    const user = userEvent.setup();
    const save = vi.fn<PdfExportAdapter["save"]>();
    save.mockResolvedValue("/tmp/spieltag.pdf");
    renderOverview({ pdfExport: { save } });

    await user.click(
      screen.getByRole("button", {
        name: "Spieltag 2 als PDF exportieren"
      })
    );

    await screen.findByText("PDF gespeichert: /tmp/spieltag.pdf");
    expect(pdfMocks.buildPdfReport).toHaveBeenCalledWith(
      expect.anything(),
      "game-day",
      { gameDayId: 2 }
    );
    expect(save.mock.calls[0][0].fileName).toBe("bericht-game-day.pdf");
  });

  it("zeigt einen verständlichen Fehler, wenn das Speichern scheitert", async () => {
    const user = userEvent.setup();
    const save = vi.fn<PdfExportAdapter["save"]>();
    save.mockRejectedValue(
      new Error("Der Zielordner „/nicht/vorhanden“ existiert nicht.")
    );
    renderOverview({ pdfExport: { save } });

    await user.click(
      screen.getByRole("button", { name: "Mitgliederstatistik exportieren" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Der Zielordner „/nicht/vorhanden“ existiert nicht."
    );
  });

  it("deaktiviert den Spieltagsbericht ohne vorhandene Spieltage", () => {
    const season = { ...overviewSeason(), gameDays: [] };
    renderOverview({ season });

    expect(
      screen.getByRole("button", { name: "Spieltagsbericht exportieren" })
    ).toBeDisabled();
  });
});
