import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import {
  addGameDay,
  addHighlights,
  addMember,
  addPriceRule,
  addSingleHighlight,
  createSeason,
  createTeamProfile,
  DomainError,
  setGameDayMemberLiability,
  type Season
} from "../../domain";
import {
  addStandardBillingHighlights,
  addStandardRules,
  makeSeason,
  memberIdByName
} from "../../domain/__tests__/fixtures";
import {
  buildPdfReport,
  renderPdfBytes,
  type PdfReportKind,
  type PdfReportOptions
} from "../pdf/report";

const CREATED_AT = new Date("2026-12-05T10:30:00");

interface RenderedPdf {
  pageCount: number;
  pages: string[];
  text: string;
}

async function renderReport(
  season: Season,
  kind: PdfReportKind,
  options: PdfReportOptions = {}
): Promise<RenderedPdf> {
  const report = buildPdfReport(season, kind, {
    ...options,
    createdAt: CREATED_AT
  });
  const bytes = await renderPdfBytes(report);

  expect(bytes.length).toBeGreaterThan(100);
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");

  const pdfLibDocument = await PDFDocument.load(bytes);
  const loaded = await getDocument({
    data: new Uint8Array(bytes),
    disableWorker: true,
    useSystemFonts: true
  }).promise;

  expect(loaded.numPages).toBe(pdfLibDocument.getPageCount());

  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= loaded.numPages; pageNumber += 1) {
    const page = await loaded.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(
      content.items
        .map((item) => item.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
    );
  }

  return {
    pageCount: loaded.numPages,
    pages,
    text: pages.join("\n")
  };
}

function makeLongSeason(memberCount: number): Season {
  let season = createSeason(
    createTeamProfile({
      profileName: "SV Langtabelle",
      seasonLabel: "2026/27"
    })
  );
  for (let index = 1; index <= memberCount; index += 1) {
    season = addMember(season, {
      id: index,
      displayName: `Mitglied ${String(index).padStart(3, "0")}`
    });
  }
  season = addGameDay(season, { id: 1, name: "Spieltag 1" });
  season = addPriceRule(season, {
    id: 1,
    category: "shortleg",
    rangeMin: 15,
    rangeMax: 17,
    pricePerPayerCents: 50
  });
  season = addSingleHighlight(season, {
    gameDayId: 1,
    category: "shortleg",
    numericValue: 17,
    throwerMemberId: 1
  });
  return season;
}

describe("PDF-Exporte (§9 TEST_PLAN)", () => {
  it(
    "erzeugt alle vier Exportarten mit Team, Saison, Datum und Beträgen",
    async () => {
      const season = addStandardBillingHighlights(
        addStandardRules(makeSeason())
      );

      const summary = await renderReport(season, "season-summary");
      expect(summary.text).toContain("Gesamtabrechnung der Saison");
      expect(summary.text).toContain("Testmannschaft");
      expect(summary.text).toContain("2026/27");
      expect(summary.text).toContain("05.12.2026");
      expect(summary.text).toContain("7,80 €");
      expect(summary.text).toContain("Mitgliederabrechnung");
      expect(summary.text).toContain("Spieltagsübersicht");
      expect(summary.text).toContain("Aufschlüsselung nach Highlight-Art");

      const gameDay = await renderReport(season, "game-day", {
        gameDayId: season.gameDays[0].id
      });
      expect(gameDay.text).toContain("Spieltagsbericht: Spieltag 1");
      expect(gameDay.text).toContain("Hannes");
      expect(gameDay.text).toContain("Erfasste Highlights");
      expect(gameDay.text).toContain("7,80 €");

      const memberStatistics = await renderReport(
        season,
        "member-statistics"
      );
      expect(memberStatistics.text).toContain("Mitgliederstatistik");
      expect(memberStatistics.text).toContain("Hannes");
      expect(memberStatistics.text).toContain(
        "Ein Doppel-Shortleg zählt in der Gesamtstatistik als ein Ereignis"
      );
      expect(memberStatistics.text).toContain("7,80 €");

      const highlights = await renderReport(season, "season-highlights");
      expect(highlights.text).toContain(
        "Saisonübersicht mit allen Highlights"
      );
      expect(highlights.text).toContain("Alle Highlight-Ereignisse");
      expect(highlights.text).toContain("Spieltage");
      expect(highlights.text).toContain("Highfinish 100–129");
      expect(highlights.text).toContain("7,80 €");
    },
    30000
  );

  it(
    "stellt Umlaute, Eurobeträge und deutsche Datumsangaben korrekt dar",
    async () => {
      let season = createSeason(
        createTeamProfile({
          profileName: "Mannschaft ÄÖÜ",
          seasonLabel: "Saison 2026/27"
        })
      );
      season = addMember(season, { id: 1, displayName: "Jörg" });
      season = addMember(season, { id: 2, displayName: "Müller" });
      season = addGameDay(season, { id: 1, name: "Spieltag 1" });
      season = addPriceRule(season, {
        id: 1,
        category: "shortleg",
        rangeMin: 15,
        rangeMax: 17,
        pricePerPayerCents: 123456
      });
      season = addSingleHighlight(season, {
        gameDayId: 1,
        category: "shortleg",
        numericValue: 17,
        throwerMemberId: 1
      });

      const rendered = await renderReport(season, "season-highlights");

      expect(rendered.text).toContain("Mannschaft ÄÖÜ");
      expect(rendered.text).toContain("Jörg");
      expect(rendered.text).toContain("1.234,56 €");
      expect(rendered.text).toContain("05.12.2026");

      const memberStatistics = await renderReport(
        season,
        "member-statistics"
      );
      expect(memberStatistics.text).toContain("Jörg");
      expect(memberStatistics.text).toContain("Müller");
      expect(memberStatistics.text).toContain("1.234,56 €");
    },
    30000
  );

  it(
    "erzeugt mehrseitige Tabellen und wiederholt die Tabellenköpfe",
    async () => {
      const season = makeLongSeason(120);
      const rendered = await renderReport(season, "season-summary");

      expect(rendered.pageCount).toBeGreaterThanOrEqual(4);
      expect(rendered.pages[0]).toContain("Gesamtabrechnung der Saison");
      expect(rendered.pages[0]).toContain("Soll gesamt");
      expect(rendered.pages[1]).toContain("Mitglied");
      expect(rendered.pages[1]).toContain("Soll gesamt");
      expect(rendered.pages[2]).toContain("Mitglied");
      expect(rendered.pages[2]).toContain("Soll gesamt");
      expect(rendered.text).toContain("Mitglied 120");
      expect(rendered.text).toMatch(/Seite \d+ von \d+/);
    },
    30000
  );

  it(
    "weist unzugeordnete Highlights und unvollständige Summen aus",
    async () => {
      let season = makeSeason();
      season = addSingleHighlight(season, {
        gameDayId: season.gameDays[0].id,
        category: "highscore",
        numericValue: 200,
        throwerMemberId: memberIdByName(season, "Sven")
      });

      const summary = await renderReport(season, "season-summary");
      expect(summary.text).toContain("keine gültige Preisregel");
      expect(summary.text).toContain("unvollständig");

      const gameDay = await renderReport(season, "game-day", {
        gameDayId: season.gameDays[0].id
      });
      expect(gameDay.text).toContain("keine gültige Preisregel");
      expect(gameDay.text).toContain("unvollständig");
    },
    30000
  );

  it(
    "listet auch Spieltage ohne Highlights in der Saisonübersicht",
    async () => {
      const season = makeSeason();
      const rendered = await renderReport(season, "season-highlights");

      expect(rendered.text).toContain("Spieltage");
      expect(rendered.text).toContain("Spieltag 1");
      expect(rendered.text).toContain("Es wurden noch keine Highlights erfasst.");
    },
    30000
  );

  it(
    "zeigt Batch-Doppel-Shortlegs und die Beitragspflicht im Spieltagsbericht",
    async () => {
      let season = addStandardRules(makeSeason());
      const gameDayId = season.gameDays[0].id;
      const hannes = memberIdByName(season, "Hannes");
      const maurice = memberIdByName(season, "Maurice");
      season = setGameDayMemberLiability(season, gameDayId, hannes, false);
      season = addHighlights(season, {
        gameDayId,
        category: "shortleg",
        eventType: "double",
        numericValue: 20,
        throwerMemberIds: [hannes, maurice],
        count: 2
      });

      const rendered = await renderReport(season, "game-day", { gameDayId });

      expect(rendered.text).toContain("nicht beitragspflichtig");
      expect(rendered.text).toContain("Hannes");
      expect(rendered.text).toContain("Maurice");
      expect(rendered.text.match(/Hannes & Maurice/g)).toHaveLength(2);
    },
    30000
  );

  it("meldet einen unbekannten Spieltag verständlich", () => {    const season = makeSeason();

    expect(() =>
      buildPdfReport(season, "game-day", { gameDayId: 9999 })
    ).toThrowError(DomainError);

    try {
      buildPdfReport(season, "game-day", { gameDayId: 9999 });
    } catch (error) {
      expect((error as DomainError).code).toBe("NOT_FOUND");
      expect((error as DomainError).message).toContain(
        "Spieltag wurde nicht gefunden"
      );
    }
  });

  it("erzeugt plattformunabhängige Dateinamen mit .pdf-Endung", () => {
    const season = makeSeason();
    const report = buildPdfReport(season, "season-summary", {
      createdAt: CREATED_AT
    });

    expect(report.fileName.endsWith(".pdf")).toBe(true);
    expect(report.fileName).toContain("Gesamtabrechnung");
    expect(report.fileName).toContain("2026-12-05");
    expect(report.fileName).not.toMatch(/[\\/:*?"<>|]/);
  });
});
