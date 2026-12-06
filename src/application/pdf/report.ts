/**
 * PDF-Erzeugung für die vier vorgesehenen Auswertungen.
 *
 * Die Inhalte werden ausschließlich aus der Domain-Aggregation aufgebaut.
 * Die PDF-Bibliothek arbeitet vollständig offline; Roboto wird aus dem
 * mitgelieferten virtuellen Dateisystem eingebettet und unterstützt Umlaute
 * sowie das Eurozeichen auf allen Zielplattformen.
 */
import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import type {
  Content,
  TableCell,
  TDocumentDefinitions
} from "pdfmake/interfaces";
import {
  calculateGameDayBilling,
  calculateHighlightStatistics,
  calculateMemberStatistics,
  calculateRuleStatistics,
  calculateSeasonBilling,
  calculateSeasonOverview,
  CATEGORY_LABELS,
  DomainError,
  formatEuro,
  formatRange,
  type Category,
  type GameDay,
  type HighlightEvent,
  type PriceRule,
  type Season,
  type VenueType
} from "../../domain";
import { formatGermanDate, formatGermanDateTime } from "../format";

export type PdfReportKind =
  | "season-summary"
  | "game-day"
  | "member-statistics"
  | "season-highlights";

export interface PdfReportOptions {
  gameDayId?: number;
  /** Für reproduzierbare Tests injizierbar. */
  createdAt?: Date;
}

export interface PdfReport {
  kind: PdfReportKind;
  title: string;
  fileName: string;
  docDefinition: TDocumentDefinitions;
}

const VENUE_LABELS: Record<VenueType, string> = {
  home: "Heim",
  away: "Auswärts"
};

const PDF_COLORS = {
  text: "#1f2933",
  muted: "#62757d",
  border: "#c6d2d6",
  headerFill: "#e8eef5",
  warningFill: "#fff4e5",
  warningText: "#8a4b00",
  totalFill: "#f2f6f7"
};

type PdfMakeWithVfs = typeof pdfMake & {
  vfs?: Record<string, string>;
};

const pdfWithVfs = pdfMake as PdfMakeWithVfs;
pdfWithVfs.vfs = pdfFonts as unknown as Record<string, string>;

function textOrDash(value: string | null | undefined): string {
  return value && value.trim().length > 0 ? value : "—";
}

function statusLabel(status: "active" | "archived"): string {
  return status === "active" ? "aktiv" : "ehemalig";
}

function archiveOptionLabel(option: "A" | "B" | null): string {
  return option ? `Option ${option}` : "—";
}

function venueLabel(venue: VenueType | null): string {
  return venue ? VENUE_LABELS[venue] : "—";
}

function optionLabel(mode: "exempt_both" | "half_each"): string {
  return mode === "exempt_both"
    ? "Option A – beide Werfer befreit"
    : "Option B – Hälfte je Werfer";
}

function moneyCell(cents: number, incomplete = false): TableCell {
  return {
    text: `${formatEuro(cents)}${incomplete ? " *" : ""}`,
    alignment: "right"
  };
}

function textCell(value: string | number): TableCell {
  return { text: String(value) };
}

function headerCell(value: string): TableCell {
  return {
    text: value,
    bold: true,
    fillColor: PDF_COLORS.headerFill,
    color: PDF_COLORS.text
  };
}

function totalCell(value: string | number): TableCell {
  return { text: String(value), bold: true, fillColor: PDF_COLORS.totalFill };
}

function totalMoneyCell(cents: number, incomplete = false): TableCell {
  return {
    text: `${formatEuro(cents)}${incomplete ? " *" : ""}`,
    alignment: "right",
    bold: true,
    fillColor: PDF_COLORS.totalFill
  };
}

function table(
  headers: readonly string[],
  rows: readonly TableCell[][],
  widths: readonly (string | number)[]
): Content {
  return {
    table: {
      headerRows: 1,
      widths: [...widths],
      body: [headers.map(headerCell), ...rows.map((row) => [...row])]
    },
    layout: "lightHorizontalLines"
  };
}

function heading(value: string): Content {
  return { text: value, style: "section" };
}

function warningBox(value: string): Content {
  return {
    table: {
      widths: ["*"],
      body: [
        [
          {
            text: value,
            fillColor: PDF_COLORS.warningFill,
            color: PDF_COLORS.warningText,
            margin: [8, 6, 8, 6]
          }
        ]
      ]
    },
    layout: "noBorders",
    margin: [0, 4, 0, 10]
  };
}

function summaryTable(rows: readonly (readonly string[])[]): Content {
  return {
    table: {
      widths: ["*", "*", "*", "*"],
      body: [
        rows.map(([label]) => ({
          text: label,
          color: PDF_COLORS.muted,
          fontSize: 8,
          bold: true
        })),
        rows.map(([, value]) => ({ text: value, fontSize: 11, bold: true }))
      ]
    },
    layout: "noBorders",
    margin: [0, 2, 0, 10]
  };
}

function incompleteNotice(
  unassignedCount: number,
  overviewIncomplete: boolean
): Content | null {
  if (!overviewIncomplete) {
    return null;
  }
  return warningBox(
    `${unassignedCount} ${unassignedCount === 1 ? "Highlight hat" : "Highlights haben"} keine gültige Preisregel. Die mit * gekennzeichneten Summen sind unvollständig; es wird kein Ersatzpreis geschätzt.`
  );
}

function titleContent(
  title: string,
  season: Season,
  createdAt: Date
): Content {
  const seasonLabel = season.profile.seasonLabel
    ? ` · ${season.profile.seasonLabel}`
    : "";
  return {
    stack: [
      { text: title, style: "title" },
      {
        text: `${season.profile.profileName}${seasonLabel}`,
        style: "subtitle"
      },
      {
        text: `Erstellt am ${formatGermanDateTime(createdAt)}`,
        style: "meta",
        margin: [0, 0, 0, 12]
      }
    ]
  };
}

function ruleLabel(rule: PriceRule | null | undefined): string {
  return rule
    ? `${CATEGORY_LABELS[rule.category]} ${formatRange(rule)} · ${formatEuro(
        rule.pricePerPayerCents
      )}`
    : "keine gültige Preisregel";
}

function ruleById(
  rules: readonly PriceRule[],
  ruleId: number | null
): PriceRule | null {
  return ruleId === null
    ? null
    : rules.find((rule) => rule.id === ruleId) ?? null;
}

function gameDayMetaRow(gameDay: GameDay): readonly [string, string][] {
  return [
    ["Spieltag", `${gameDay.position} – ${gameDay.name}`],
    ["Datum", formatGermanDate(gameDay.date)],
    ["Gegner", textOrDash(gameDay.opponent)],
    ["Spielort", venueLabel(gameDay.venueType)],
    ["Uhrzeit", textOrDash(gameDay.startTime)],
    ["Doppel-Shortleg-Abrechnung", optionLabel(gameDay.doubleBillingMode)]
  ];
}

function eventThrowerNames(event: HighlightEvent): string {
  return event.throwers
    .map((thrower) => thrower.displayNameSnapshot)
    .join(" & ");
}

function eventTypeLabel(event: HighlightEvent): string {
  return event.eventType === "double" ? "Doppel-Shortleg" : "Einzel";
}

function findGameDay(season: Season, gameDayId: number): GameDay {
  const gameDay = season.gameDays.find(
    (candidate) => candidate.id === gameDayId
  );
  if (!gameDay) {
    throw new DomainError("NOT_FOUND", "Der Spieltag wurde nicht gefunden.", {
      gameDayId
    });
  }
  return gameDay;
}

function buildSeasonSummary(
  season: Season,
  createdAt: Date
): TDocumentDefinitions {
  const overview = calculateSeasonOverview(season);
  const billing = calculateSeasonBilling(season);

  const content: Content[] = [
    titleContent("Gesamtabrechnung der Saison", season, createdAt)
  ];

  const notice = incompleteNotice(
    overview.unassignedCount,
    overview.incomplete
  );
  if (notice) {
    content.push(notice);
  }

  content.push(
    summaryTable([
      ["Gesamtbetrag", "Spieltage", "Highlights", "Ohne Preisregel"],
      [
        `${formatEuro(overview.totalCents)}${overview.incomplete ? " *" : ""}`,
        String(overview.gameDayCount),
        String(overview.highlightCount),
        String(overview.unassignedCount)
      ]
    ])
  );

  content.push(heading("Mitgliederabrechnung"));
  content.push(
    table(
      [
        "Mitglied",
        "Zustand",
        "Austrittsoption",
        "Soll gesamt",
        "Eigene Highlights"
      ],
      [
        ...overview.members.map((member) => [
          textCell(member.displayName),
          textCell(statusLabel(member.status)),
          textCell(archiveOptionLabel(member.archiveOption)),
          moneyCell(member.totalCents, member.incomplete),
          textCell(member.highlightCount)
        ]),
        [
          totalCell("Gesamt"),
          totalCell(""),
          totalCell(""),
          totalMoneyCell(overview.totalCents, overview.incomplete),
          totalCell(overview.highlightCount)
        ]
      ],
      ["*", 55, 55, 70, 70]
    )
  );

  content.push(heading("Spieltagsübersicht"));
  content.push(
    table(
      [
        "Nr.",
        "Name",
        "Datum",
        "Gegner",
        "Ort",
        "Uhrzeit",
        "Soll",
        "Highlights"
      ],
      [
        ...overview.gameDays.map((gameDay) => [
          textCell(gameDay.position),
          textCell(gameDay.name),
          textCell(formatGermanDate(gameDay.date)),
          textCell(textOrDash(gameDay.opponent)),
          textCell(venueLabel(gameDay.venueType)),
          textCell(textOrDash(gameDay.startTime)),
          moneyCell(gameDay.totalCents, gameDay.incomplete),
          textCell(gameDay.highlightCount)
        ]),
        [
          totalCell(""),
          totalCell("Gesamt"),
          totalCell(""),
          totalCell(""),
          totalCell(""),
          totalCell(""),
          totalMoneyCell(overview.totalCents, overview.incomplete),
          totalCell(overview.highlightCount)
        ]
      ],
      [28, "*", 58, "*", 45, 42, 62, 52]
    )
  );

  content.push(heading("Aufschlüsselung nach Highlight-Art"));
  content.push(
    table(
      ["Kategorie", "Highlights", "Soll"],
      [
        ...(["highscore", "highfinish", "shortleg"] as Category[]).map(
          (category) => [
            textCell(CATEGORY_LABELS[category]),
            textCell(overview.byCategory[category]),
            moneyCell(billing.byCategory[category], overview.incomplete)
          ]
        ),
        [
          totalCell("Gesamt"),
          totalCell(overview.highlightCount),
          totalMoneyCell(overview.totalCents, overview.incomplete)
        ]
      ],
      ["*", 80, 90]
    )
  );

  if (overview.unassignedCount > 0) {
    content.push(heading("Highlights ohne gültige Preisregel"));
    content.push(
      warningBox(
        `${overview.unassignedCount} ${overview.unassignedCount === 1 ? "Highlight ist" : "Highlights sind"} keiner gültigen Preisregel zugeordnet. Sie sind in den Highlight-Anzahlen enthalten, erzeugen aber keinen Beitrag.`
      )
    );
  }

  return baseDocument(season, content);
}

function buildGameDayReport(
  season: Season,
  gameDay: GameDay,
  createdAt: Date
): TDocumentDefinitions {
  const dayBilling = calculateGameDayBilling(
    gameDay,
    season.gameDayMembers,
    season.highlights,
    season.priceRules
  );
  const statistics = calculateHighlightStatistics(season, {
    gameDayId: gameDay.id
  });
  const snapshots = season.gameDayMembers
    .filter((snapshot) => snapshot.gameDayId === gameDay.id)
    .sort(
      (a, b) =>
        a.displayNameSnapshot.localeCompare(b.displayNameSnapshot, "de") ||
        a.memberId - b.memberId
    );
  const amountByMember = new Map(
    dayBilling.memberTotals.map((entry) => [entry.memberId, entry.cents])
  );
  const countByMember = new Map(
    statistics.byThrower.map((entry) => [entry.memberId, entry.count])
  );
  const eventById = new Map(
    season.highlights
      .filter((event) => event.gameDayId === gameDay.id)
      .map((event) => [event.id, event])
  );

  const content: Content[] = [
    titleContent(`Spieltagsbericht: ${gameDay.name}`, season, createdAt)
  ];

  const notice = incompleteNotice(
    statistics.unassignedCount,
    dayBilling.incomplete
  );
  if (notice) {
    content.push(notice);
  }

  content.push(
    summaryTable([
      ["Gesamtbetrag", "Highlights", "Doppel-Shortlegs", "Ohne Preisregel"],
      [
        `${formatEuro(dayBilling.totalCents)}${dayBilling.incomplete ? " *" : ""}`,
        String(dayBilling.highlightCount),
        String(statistics.doubleShortlegs),
        String(statistics.unassignedCount)
      ]
    ])
  );

  content.push(heading("Spieltagsdaten"));
  content.push(
    table(
      ["Angabe", "Wert"],
      gameDayMetaRow(gameDay).map(([label, value]) => [
        textCell(label),
        textCell(value)
      ]),
      [150, "*"]
    )
  );

  content.push(heading("Mitgliederabrechnung"));
  content.push(
    table(
      ["Mitglied", "Beitragspflicht", "Soll", "Eigene Highlights"],
      [
        ...snapshots.map((snapshot) => [
          textCell(snapshot.displayNameSnapshot),
          textCell(snapshot.isLiable ? "beitragspflichtig" : "nicht beitragspflichtig"),
          moneyCell(
            amountByMember.get(snapshot.memberId) ?? 0,
            dayBilling.incomplete
          ),
          textCell(countByMember.get(snapshot.memberId) ?? 0)
        ]),
        [
          totalCell("Gesamt"),
          totalCell(""),
          totalMoneyCell(dayBilling.totalCents, dayBilling.incomplete),
          totalCell(dayBilling.highlightCount)
        ]
      ],
      ["*", 85, 70, 75]
    )
  );

  content.push(heading("Erfasste Highlights"));
  if (dayBilling.eventBillings.length === 0) {
    content.push({
      text: "An diesem Spieltag wurden keine Highlights erfasst.",
      style: "muted"
    });
  } else {
    content.push(
      table(
        ["Werfer", "Kategorie", "Art", "Wert", "Preisregel", "Beitrag"],
        [
          ...dayBilling.eventBillings.map((eventBilling) => {
            const event = eventById.get(eventBilling.eventId);
            const rule = ruleById(season.priceRules, eventBilling.ruleId);
            return [
              textCell(event ? eventThrowerNames(event) : "—"),
              textCell(
                event ? CATEGORY_LABELS[event.category] : "—"
              ),
              textCell(event ? eventTypeLabel(event) : "—"),
              textCell(event ? event.numericValue : "—"),
              textCell(ruleLabel(rule)),
              moneyCell(eventBilling.totalCents, !eventBilling.valid)
            ];
          }),
          [
            totalCell("Gesamt"),
            totalCell(""),
            totalCell(""),
            totalCell(""),
            totalCell(""),
            totalMoneyCell(dayBilling.totalCents, dayBilling.incomplete)
          ]
        ],
        ["*", 55, 55, 40, 105, 55]
      )
    );
  }

  return baseDocument(season, content);
}

function buildMemberStatistics(
  season: Season,
  createdAt: Date
): TDocumentDefinitions {
  const billing = calculateSeasonBilling(season);
  const memberStatistics = calculateMemberStatistics(season);
  const ruleStatistics = calculateRuleStatistics(season);
  const overview = calculateSeasonOverview(season);
  const seasonStatistics = calculateHighlightStatistics(season);
  const amountByMember = new Map(
    billing.memberTotals.map((entry) => [entry.memberId, entry.cents])
  );
  const memberById = new Map(
    season.members.map((member) => [member.id, member])
  );

  const content: Content[] = [
    titleContent("Mitgliederstatistik", season, createdAt)
  ];

  const notice = incompleteNotice(
    overview.unassignedCount,
    overview.incomplete
  );
  if (notice) {
    content.push(notice);
  }

  content.push(
    summaryTable([
      ["Mitglieder", "Highlights", "Doppel-Shortlegs", "Gesamtbetrag"],
      [
        String(overview.memberCount),
        String(overview.highlightCount),
        String(seasonStatistics.doubleShortlegs),
        `${formatEuro(overview.totalCents)}${overview.incomplete ? " *" : ""}`
      ]
    ])
  );

  content.push(heading("Mitglieder mit Soll und persönlichen Anzahlen"));
  content.push(
    table(
      [
        "Mitglied",
        "Zustand",
        "Soll gesamt",
        "Gesamt",
        "Highscore",
        "Highfinish",
        "Shortleg (davon Doppel)"
      ],
      [
        ...memberStatistics.members.map((entry) => {
          const member = memberById.get(entry.memberId);
          return [
            textCell(member?.displayName ?? `Mitglied ${entry.memberId}`),
            textCell(statusLabel(member?.status ?? "archived")),
            moneyCell(
              amountByMember.get(entry.memberId) ?? 0,
              overview.incomplete
            ),
            textCell(entry.total),
            textCell(entry.byCategory.highscore),
            textCell(entry.byCategory.highfinish),
            textCell(
              `${entry.byCategory.shortleg} (${entry.doubleShortlegs})`
            )
          ];
        }),
        [
          totalCell("Gesamt"),
          totalCell(""),
          totalMoneyCell(overview.totalCents, overview.incomplete),
          totalCell(overview.highlightCount),
          totalCell(overview.byCategory.highscore),
          totalCell(overview.byCategory.highfinish),
          totalCell(
            `${overview.byCategory.shortleg} (${seasonStatistics.doubleShortlegs})`
          )
        ]
      ],
      ["*", 50, 65, 45, 52, 52, 78]
    )
  );

  content.push({
    text: "Ein Doppel-Shortleg zählt in der Gesamtstatistik als ein Ereignis und in der persönlichen Statistik für beide Werfer jeweils einmal.",
    style: "muted",
    margin: [0, 6, 0, 10]
  });

  content.push(heading("Aufschlüsselung nach Regel"));
  const ruleRows: TableCell[][] = [];
  for (const member of memberStatistics.members) {
    const memberName =
      memberById.get(member.memberId)?.displayName ??
      `Mitglied ${member.memberId}`;
    if (member.byRule.length === 0 && member.unassignedCount === 0) {
      continue;
    }
    for (const rule of member.byRule) {
      const priceRule = ruleById(season.priceRules, rule.ruleId);
      ruleRows.push([
        textCell(memberName),
        textCell(ruleLabel(priceRule)),
        textCell(rule.count)
      ]);
    }
    if (member.unassignedCount > 0) {
      ruleRows.push([
        textCell(memberName),
        textCell("keine gültige Preisregel"),
        textCell(member.unassignedCount)
      ]);
    }
  }

  if (ruleRows.length === 0) {
    content.push({
      text: "Es sind noch keine persönlichen Highlight-Zuordnungen vorhanden.",
      style: "muted"
    });
  } else {
    content.push(table(["Mitglied", "Regel", "Anzahl"], ruleRows, ["*", "*", 60]));
  }

  content.push(heading("Regelübersicht der Saison"));
  content.push(
    table(
      ["Kategorie", "Bereich", "Preis", "Highlights"],
      [
        ...ruleStatistics.rules.map((rule) => [
          textCell(CATEGORY_LABELS[rule.category]),
          textCell(`${rule.rangeMin}–${rule.rangeMax}`),
          textCell(formatEuro(rule.pricePerPayerCents)),
          textCell(rule.count)
        ]),
        [
          totalCell("Ohne gültige Preisregel"),
          totalCell(""),
          totalCell(""),
          totalCell(ruleStatistics.unassignedCount)
        ]
      ],
      [90, 90, 100, 80]
    )
  );

  return baseDocument(season, content);
}

function buildSeasonHighlights(
  season: Season,
  createdAt: Date
): TDocumentDefinitions {
  const overview = calculateSeasonOverview(season);
  const billing = calculateSeasonBilling(season);
  const gameDayById = new Map(
    season.gameDays.map((gameDay) => [gameDay.id, gameDay])
  );
  const billingByEvent = new Map(
    billing.gameDays.flatMap((day) =>
      day.eventBillings.map((eventBilling) => [
        eventBilling.eventId,
        eventBilling
      ] as const)
    )
  );

  const events = [...season.highlights].sort((a, b) => {
    const dayA = gameDayById.get(a.gameDayId)?.position ?? 0;
    const dayB = gameDayById.get(b.gameDayId)?.position ?? 0;
    return dayA - dayB || a.id - b.id;
  });

  const content: Content[] = [
    titleContent("Saisonübersicht mit allen Highlights", season, createdAt)
  ];

  const notice = incompleteNotice(
    overview.unassignedCount,
    overview.incomplete
  );
  if (notice) {
    content.push(notice);
  }

  content.push(
    summaryTable([
      ["Spieltage", "Highlights", "Gesamtbetrag", "Ohne Preisregel"],
      [
        String(overview.gameDayCount),
        String(overview.highlightCount),
        `${formatEuro(overview.totalCents)}${overview.incomplete ? " *" : ""}`,
        String(overview.unassignedCount)
      ]
    ])
  );

  content.push(heading("Spieltage"));
  content.push(
    table(
      ["Nr.", "Spieltag", "Datum", "Gegner", "Soll", "Highlights"],
      overview.gameDays.map((gameDay) => [
        textCell(gameDay.position),
        textCell(gameDay.name),
        textCell(formatGermanDate(gameDay.date)),
        textCell(textOrDash(gameDay.opponent)),
        moneyCell(gameDay.totalCents, gameDay.incomplete),
        textCell(gameDay.highlightCount)
      ]),
      [28, "*", 58, "*", 62, 55]
    )
  );

  if (events.length === 0) {
    content.push({
      text: "Es wurden noch keine Highlights erfasst.",
      style: "muted"
    });
    return baseDocument(season, content);
  }

  content.push(heading("Alle Highlight-Ereignisse"));
  content.push(
    table(
      [
        "Spieltag",
        "Werfer",
        "Kategorie",
        "Art",
        "Wert",
        "Preisregel",
        "Beitrag"
      ],
      [
        ...events.map((event) => {
          const gameDay = gameDayById.get(event.gameDayId);
          const eventBilling = billingByEvent.get(event.id);
          const rule = ruleById(season.priceRules, event.ruleId);
          return [
            textCell(
              gameDay
                ? `${gameDay.position} – ${gameDay.name}`
                : `Spieltag ${event.gameDayId}`
            ),
            textCell(eventThrowerNames(event)),
            textCell(CATEGORY_LABELS[event.category]),
            textCell(eventTypeLabel(event)),
            textCell(event.numericValue),
            textCell(ruleLabel(rule)),
            moneyCell(eventBilling?.totalCents ?? 0, !eventBilling?.valid)
          ];
        }),
        [
          totalCell("Gesamt"),
          totalCell(""),
          totalCell(""),
          totalCell(""),
          totalCell(""),
          totalCell(""),
          totalMoneyCell(overview.totalCents, overview.incomplete)
        ]
      ],
      [85, "*", 55, 55, 35, 105, 55]
    )
  );

  return baseDocument(season, content);
}

function baseDocument(
  season: Season,
  content: Content[]
): TDocumentDefinitions {
  return {
    pageSize: "A4",
    pageMargins: [40, 54, 40, 48],
    info: {
      title: "Highlightkasse",
      author: "Highlightkasse",
      creator: "Highlightkasse",
      subject: season.profile.seasonLabel ?? season.profile.profileName
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 9,
      color: PDF_COLORS.text
    },
    styles: {
      title: { fontSize: 18, bold: true, margin: [0, 0, 0, 4] },
      subtitle: { fontSize: 11, color: PDF_COLORS.muted },
      meta: { fontSize: 8.5, color: PDF_COLORS.muted },
      section: {
        fontSize: 11.5,
        bold: true,
        margin: [0, 12, 0, 5]
      },
      muted: { fontSize: 8.5, color: PDF_COLORS.muted },
      tableHeader: { bold: true }
    },
    content,
    header: (currentPage) =>
      currentPage === 1
        ? { text: "" }
        : {
            text: `${season.profile.profileName}${
              season.profile.seasonLabel
                ? ` · ${season.profile.seasonLabel}`
                : ""
            }`,
            fontSize: 8,
            color: PDF_COLORS.muted,
            margin: [40, 22, 40, 0]
          },
    footer: (currentPage, pageCount) => ({
      columns: [
        {
          text: "Highlightkasse",
          fontSize: 8,
          color: PDF_COLORS.muted
        },
        {
          text: `Seite ${currentPage} von ${pageCount}`,
          alignment: "right",
          fontSize: 8,
          color: PDF_COLORS.muted
        }
      ],
      margin: [40, 12, 40, 0]
    })
  };
}

function sanitizeFileNamePart(value: string): string {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized.length > 0 ? normalized : "Highlightkasse";
}

function isoDatePart(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fileNameFor(
  season: Season,
  kind: PdfReportKind,
  gameDay: GameDay | null,
  createdAt: Date
): string {
  const base = [
    "Highlightkasse",
    sanitizeFileNamePart(season.profile.profileName),
    season.profile.seasonLabel
      ? sanitizeFileNamePart(season.profile.seasonLabel)
      : null
  ]
    .filter((part): part is string => Boolean(part))
    .join("_");

  const suffix =
    kind === "season-summary"
      ? "Gesamtabrechnung"
      : kind === "member-statistics"
        ? "Mitgliederstatistik"
        : kind === "season-highlights"
          ? "Saisonuebersicht_Highlights"
          : `Spieltag_${String(gameDay?.position ?? 0).padStart(2, "0")}_${sanitizeFileNamePart(
              gameDay?.name ?? "Spieltag"
            )}`;

  return `${base}_${suffix}_${isoDatePart(createdAt)}.pdf`;
}

export function buildPdfReport(
  season: Season,
  kind: PdfReportKind,
  options: PdfReportOptions = {}
): PdfReport {
  const createdAt = options.createdAt ?? new Date();
  const gameDay =
    kind === "game-day"
      ? findGameDay(season, options.gameDayId ?? Number.NaN)
      : null;

  const title =
    kind === "season-summary"
      ? "Gesamtabrechnung der Saison"
      : kind === "member-statistics"
        ? "Mitgliederstatistik"
        : kind === "season-highlights"
          ? "Saisonübersicht mit allen Highlights"
          : `Spieltagsbericht: ${gameDay?.name ?? ""}`;

  const docDefinition =
    kind === "season-summary"
      ? buildSeasonSummary(season, createdAt)
      : kind === "member-statistics"
        ? buildMemberStatistics(season, createdAt)
        : kind === "season-highlights"
          ? buildSeasonHighlights(season, createdAt)
          : buildGameDayReport(season, gameDay as GameDay, createdAt);

  return {
    kind,
    title,
    fileName: fileNameFor(season, kind, gameDay, createdAt),
    docDefinition
  };
}

export async function renderPdfBytes(
  report: PdfReport
): Promise<Uint8Array> {
  const buffer = await pdfMake.createPdf(report.docDefinition).getBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0 || bytes[0] !== 0x25) {
    throw new Error("Das erzeugte PDF enthält keine gültigen Daten.");
  }
  return bytes;
}
