import { useState } from "react";
import {
  calculateHighlightStatistics,
  calculateMemberStatistics,
  calculateRuleStatistics,
  calculateSeasonBilling,
  calculateSeasonOverview,
  CATEGORIES,
  CATEGORY_LABELS,
  formatEuro,
  type Category,
  type Season,
  type VenueType
} from "../../domain";
import type { PdfReportKind } from "../../application/pdf/report";
import type { PdfExportAdapter } from "../../application/pdfExport";
import { describeError, formatDate } from "../lib/format";

export interface OverviewPageProps {
  season: Season;
  onOpenGameDay: (gameDayId: number) => void;
  onOpenPriceList?: () => void;
  pdfExport: PdfExportAdapter;
}

const VENUE_LABELS: Record<VenueType, string> = {
  home: "Heim",
  away: "Auswärts"
};

function statusLabel(status: "active" | "archived"): string {
  return status === "active" ? "aktiv" : "ehemalig";
}

function archiveOptionLabel(option: "A" | "B" | null): string {
  return option ? `Option ${option}` : "—";
}

function optionalText(value: string | null | undefined): string {
  return value && value.trim().length > 0 ? value : "—";
}

function incompleteBadge() {
  return (
    <span className="badge badge--warning" title="Mindestens ein Highlight hat keine gültige Preisregel.">
      unvollständig
    </span>
  );
}

export function OverviewPage({
  season,
  onOpenGameDay,
  onOpenPriceList,
  pdfExport
}: OverviewPageProps) {
  const overview = calculateSeasonOverview(season);
  const billing = calculateSeasonBilling(season);

  const [filterGameDayId, setFilterGameDayId] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterMemberId, setFilterMemberId] = useState("all");

  const [selectedExportGameDayId, setSelectedExportGameDayId] = useState("");
  const [exporting, setExporting] = useState<PdfReportKind | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const filter = {
    gameDayId:
      filterGameDayId === "all" ? undefined : Number(filterGameDayId),
    category:
      filterCategory === "all"
        ? undefined
        : (filterCategory as Category),
    memberId: filterMemberId === "all" ? undefined : Number(filterMemberId)
  };

  const statistics = calculateHighlightStatistics(season, filter);
  const memberStatistics = calculateMemberStatistics(season, filter);
  const ruleStatistics = calculateRuleStatistics(season, filter);

  const memberById = new Map(
    season.members.map((member) => [member.id, member])
  );
  const gameDayById = new Map(
    season.gameDays.map((gameDay) => [gameDay.id, gameDay])
  );

  const firstUnassignedGameDayId = season.highlights.find((highlight) =>
    overview.unassignedEventIds.includes(highlight.id)
  )?.gameDayId;

  const effectiveExportGameDayId =
    selectedExportGameDayId ||
    (overview.gameDays.length > 0
      ? String(overview.gameDays[0].gameDayId)
      : "");

  const handleExport = async (
    kind: PdfReportKind,
    gameDayId?: number
  ): Promise<void> => {
    setExporting(kind);
    setExportError(null);
    setExportMessage(null);
    try {
      const { buildPdfReport, renderPdfBytes } = await import(
        "../../application/pdf/report"
      );
      const report = buildPdfReport(season, kind, { gameDayId });
      const bytes = await renderPdfBytes(report);
      const path = await pdfExport.save({
        fileName: report.fileName,
        bytes
      });
      if (path) {
        setExportMessage(`PDF gespeichert: ${path}`);
      }
    } catch (error) {
      setExportError(describeError(error));
    } finally {
      setExporting(null);
    }
  };

  return (
    <section className="page" aria-labelledby="page-title">
      <header className="page__header page__header--row">
        <div>
          <p className="eyebrow">Saison</p>
          <h1 id="page-title">Gesamtübersicht</h1>
          <p className="muted">
            Saisonweite Mitgliederabrechnung, Spieltagsübersicht und
            Highlight-Statistik. Alle Werte stammen aus der zentralen
            Beitragsberechnung.
          </p>
        </div>
      </header>

      <div className="summary-cards">
        <div className="summary-card">
          <span>Gesamtbetrag</span>
          <strong>{formatEuro(overview.totalCents)}</strong>
          {overview.incomplete ? incompleteBadge() : null}
        </div>
        <div className="summary-card">
          <span>Spieltage</span>
          <strong>{overview.gameDayCount}</strong>
        </div>
        <div className="summary-card">
          <span>Highlights</span>
          <strong>{overview.highlightCount}</strong>
        </div>
        <div className="summary-card">
          <span>Mitglieder</span>
          <strong>{overview.memberCount}</strong>
        </div>
        <div className="summary-card">
          <span>Ohne Preisregel</span>
          <strong>{overview.unassignedCount}</strong>
          {overview.incomplete ? incompleteBadge() : null}
        </div>
      </div>

      {overview.incomplete ? (
        <div className="notice notice--warning" role="status">
          <strong>
            {overview.unassignedCount === 1
              ? "1 Highlight hat keine gültige Preisregel."
              : `${overview.unassignedCount} Highlights haben keine gültige Preisregel.`}
          </strong>
          <span>
            Diese Highlights sind in den Anzahlen enthalten, erzeugen aber keinen
            Beitrag. Die betroffenen Summen sind unvollständig; es wird kein
            Ersatzpreis geschätzt.
          </span>
          <div className="notice__actions">
            {firstUnassignedGameDayId !== undefined ? (
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={() => onOpenGameDay(firstUnassignedGameDayId)}
              >
                Betroffenen Spieltag öffnen
              </button>
            ) : null}
            {onOpenPriceList ? (
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={onOpenPriceList}
              >
                Zur Preisliste
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <section className="panel" aria-labelledby="members-billing-title">
        <div className="panel__header">
          <div>
            <h2 id="members-billing-title">Saisonweite Mitgliederabrechnung</h2>
            <p className="muted">
              Soll gesamt und eigene Highlights je Mitglied. Ehemalige
              Mitglieder bleiben mit ihren historischen Beträgen enthalten.
            </p>
          </div>
        </div>

        {overview.members.length === 0 ? (
          <div className="empty-panel empty-panel--compact">
            <h3>Noch keine Mitglieder</h3>
            <p className="muted">
              Sobald Mitglieder angelegt sind, erscheint hier ihre
              Saisonabrechnung.
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table
              className="data-table"
              aria-label="Saisonweite Mitgliederabrechnung"
            >
              <thead>
                <tr>
                  <th scope="col">Mitglied</th>
                  <th scope="col">Zustand</th>
                  <th scope="col">Austrittsoption</th>
                  <th scope="col" className="numeric">
                    Soll gesamt
                  </th>
                  <th scope="col" className="numeric">
                    Eigene Highlights
                  </th>
                </tr>
              </thead>
              <tbody>
                {overview.members.map((member) => (
                  <tr key={member.memberId}>
                    <td>
                      <span className="table-primary">
                        {member.displayName}
                      </span>
                    </td>
                    <td>
                      <span
                        className={
                          member.status === "active"
                            ? "badge badge--active"
                            : "badge badge--muted"
                        }
                      >
                        {statusLabel(member.status)}
                      </span>
                    </td>
                    <td>
                      <span className="table-subtext">
                        {member.status === "archived"
                          ? archiveOptionLabel(member.archiveOption)
                          : "—"}
                      </span>
                    </td>
                    <td className="numeric">
                      {formatEuro(member.totalCents)}
                      {member.incomplete ? " *" : ""}
                    </td>
                    <td className="numeric">{member.highlightCount}</td>
                  </tr>
                ))}
                <tr className="data-table__total">
                  <td>
                    <strong>Gesamt</strong>
                  </td>
                  <td />
                  <td />
                  <td className="numeric">
                    <strong>{formatEuro(overview.totalCents)}</strong>
                    {overview.incomplete ? ` *` : ""}
                  </td>
                  <td className="numeric">
                    <strong>{overview.highlightCount}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {overview.incomplete ? (
          <p className="hint">
            * Summe unvollständig, weil mindestens ein Highlight keiner
            gültigen Preisregel zugeordnet ist.
          </p>
        ) : null}
      </section>

      <section className="panel" aria-labelledby="game-days-overview-title">
        <div className="panel__header">
          <div>
            <h2 id="game-days-overview-title">Spieltagsübersicht</h2>
            <p className="muted">
              Soll und Highlight-Anzahl je Spieltag. Ein Klick auf „Öffnen“
              zeigt die vollständige Detailansicht.
            </p>
          </div>
        </div>

        {overview.gameDays.length === 0 ? (
          <div className="empty-panel empty-panel--compact">
            <h3>Noch keine Spieltage</h3>
            <p className="muted">
              Legen Sie im Reiter „Spieltage“ den ersten Spieltag an.
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table" aria-label="Spieltagsübersicht">
              <thead>
                <tr>
                  <th scope="col">Nr.</th>
                  <th scope="col">Name</th>
                  <th scope="col">Datum</th>
                  <th scope="col">Gegner</th>
                  <th scope="col">Spielort</th>
                  <th scope="col">Uhrzeit</th>
                  <th scope="col" className="numeric">
                    Soll
                  </th>
                  <th scope="col" className="numeric">
                    Highlights
                  </th>
                  <th scope="col">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {overview.gameDays.map((gameDay) => (
                  <tr
                    key={gameDay.gameDayId}
                    className="data-table__row--clickable"
                    tabIndex={0}
                    onClick={() => onOpenGameDay(gameDay.gameDayId)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onOpenGameDay(gameDay.gameDayId);
                      }
                    }}
                  >
                    <td>{gameDay.position}</td>
                    <td>
                      <span className="table-primary">{gameDay.name}</span>
                    </td>
                    <td>{formatDate(gameDay.date)}</td>
                    <td>{optionalText(gameDay.opponent)}</td>
                    <td>
                      {gameDay.venueType
                        ? VENUE_LABELS[gameDay.venueType]
                        : "—"}
                    </td>
                    <td>{optionalText(gameDay.startTime)}</td>
                    <td className="numeric">
                      {formatEuro(gameDay.totalCents)}
                      {gameDay.incomplete ? " *" : ""}
                    </td>
                    <td className="numeric">{gameDay.highlightCount}</td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          aria-label={`${gameDay.name} öffnen`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpenGameDay(gameDay.gameDayId);
                          }}
                        >
                          Öffnen
                        </button>
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          aria-label={`${gameDay.name} als PDF exportieren`}
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleExport("game-day", gameDay.gameDayId);
                          }}
                          disabled={exporting !== null}
                        >
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="category-breakdown-title">
        <div className="panel__header">
          <div>
            <h2 id="category-breakdown-title">
              Aufschlüsselung nach Highlight-Art
            </h2>
            <p className="muted">
              Anzahl und Sollbeträge je Kategorie für die gesamte Saison.
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table" aria-label="Aufschlüsselung nach Highlight-Art">
            <thead>
              <tr>
                <th scope="col">Kategorie</th>
                <th scope="col" className="numeric">
                  Highlights
                </th>
                <th scope="col" className="numeric">
                  Soll
                </th>
              </tr>
            </thead>
            <tbody>
              {(["highscore", "highfinish", "shortleg"] as Category[]).map(
                (category) => (
                  <tr key={category}>
                    <td>{CATEGORY_LABELS[category]}</td>
                    <td className="numeric">{overview.byCategory[category]}</td>
                    <td className="numeric">
                      {formatEuro(billing.byCategory[category])}
                      {overview.incomplete ? " *" : ""}
                    </td>
                  </tr>
                )
              )}
              <tr className="data-table__total">
                <td>
                  <strong>Gesamt</strong>
                </td>
                <td className="numeric">
                  <strong>{overview.highlightCount}</strong>
                </td>
                <td className="numeric">
                  <strong>{formatEuro(overview.totalCents)}</strong>
                  {overview.incomplete ? " *" : ""}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" aria-labelledby="statistics-title">
        <div className="panel__header panel__header--row">
          <div>
            <h2 id="statistics-title">Statistik</h2>
            <p className="muted">
              Highlight-Anzahlen nach Kategorie, Regel, Mitglied und Spieltag.
              Ein Doppel-Shortleg zählt gesamt einmal und persönlich für beide
              Werfer je einmal.
            </p>
          </div>
        </div>

        <div className="filter-bar" role="group" aria-label="Statistikfilter">
          <label className="field field--inline">
            <span>Spieltag</span>
            <select
              value={filterGameDayId}
              onChange={(event) => setFilterGameDayId(event.target.value)}
            >
              <option value="all">Alle Spieltage</option>
              {overview.gameDays.map((gameDay) => (
                <option
                  key={gameDay.gameDayId}
                  value={gameDay.gameDayId}
                >
                  {gameDay.position} – {gameDay.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Kategorie</span>
            <select
              value={filterCategory}
              onChange={(event) => setFilterCategory(event.target.value)}
            >
              <option value="all">Alle Kategorien</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Mitglied</span>
            <select
              value={filterMemberId}
              onChange={(event) => setFilterMemberId(event.target.value)}
            >
              <option value="all">Alle Mitglieder</option>
              {overview.members.map((member) => (
                <option key={member.memberId} value={member.memberId}>
                  {member.displayName}
                  {member.status === "archived" ? " (ehemalig)" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="summary-cards summary-cards--compact">
          <div className="summary-card">
            <span>Highlights im Filter</span>
            <strong>{statistics.totalHighlights}</strong>
          </div>
          <div className="summary-card">
            <span>Doppel-Shortlegs</span>
            <strong>{statistics.doubleShortlegs}</strong>
          </div>
          <div className="summary-card">
            <span>Ohne Preisregel</span>
            <strong>{statistics.unassignedCount}</strong>
          </div>
        </div>

        <div className="statistics-grid">
          <div className="statistics-block">
            <h3>Nach Kategorie</h3>
            <div className="table-wrap">
              <table className="data-table" aria-label="Statistik nach Kategorie">
                <thead>
                  <tr>
                    <th scope="col">Kategorie</th>
                    <th scope="col" className="numeric">
                      Anzahl
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {CATEGORIES.map((category) => (
                    <tr key={category}>
                      <td>{CATEGORY_LABELS[category]}</td>
                      <td className="numeric">
                        {statistics.byCategory[category]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="statistics-block">
            <h3>Nach Regel</h3>
            <div className="table-wrap">
              <table className="data-table" aria-label="Statistik nach Regel">
                <thead>
                  <tr>
                    <th scope="col">Regel</th>
                    <th scope="col" className="numeric">
                      Anzahl
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ruleStatistics.rules.map((rule) => (
                    <tr key={rule.ruleId}>
                      <td>
                        <span className="table-primary">
                          {CATEGORY_LABELS[rule.category]}{" "}
                          {rule.rangeMin}–{rule.rangeMax}
                        </span>
                        <span className="table-subtext">
                          {formatEuro(rule.pricePerPayerCents)}
                          {rule.active ? "" : " · inaktiv"}
                        </span>
                      </td>
                      <td className="numeric">{rule.count}</td>
                    </tr>
                  ))}
                  {ruleStatistics.unassignedCount > 0 ? (
                    <tr>
                      <td>
                        <span className="badge badge--warning">
                          keine gültige Preisregel
                        </span>
                      </td>
                      <td className="numeric">
                        {ruleStatistics.unassignedCount}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="statistics-block">
          <h3>Nach Mitglied</h3>
          <div className="table-wrap">
            <table className="data-table" aria-label="Statistik nach Mitglied">
              <thead>
                <tr>
                  <th scope="col">Mitglied</th>
                  <th scope="col">Zustand</th>
                  <th scope="col" className="numeric">
                    Gesamt
                  </th>
                  <th scope="col" className="numeric">
                    Highscore
                  </th>
                  <th scope="col" className="numeric">
                    Highfinish
                  </th>
                  <th scope="col" className="numeric">
                    Shortleg
                  </th>
                  <th scope="col" className="numeric">
                    davon Doppel
                  </th>
                </tr>
              </thead>
              <tbody>
                {memberStatistics.members.map((entry) => {
                  const member = memberById.get(entry.memberId);
                  return (
                    <tr key={entry.memberId}>
                      <td>{member?.displayName ?? `Mitglied ${entry.memberId}`}</td>
                      <td>{statusLabel(member?.status ?? "archived")}</td>
                      <td className="numeric">{entry.total}</td>
                      <td className="numeric">
                        {entry.byCategory.highscore}
                      </td>
                      <td className="numeric">
                        {entry.byCategory.highfinish}
                      </td>
                      <td className="numeric">{entry.byCategory.shortleg}</td>
                      <td className="numeric">{entry.doubleShortlegs}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="hint">
            Highlights ohne gültige Preisregel sind in den Anzahlen enthalten,
            aber nicht in den persönlichen Regelzuordnungen.
          </p>
        </div>

        <div className="statistics-block">
          <h3>Nach Spieltag</h3>
          <div className="table-wrap">
            <table className="data-table" aria-label="Statistik nach Spieltag">
              <thead>
                <tr>
                  <th scope="col">Spieltag</th>
                  <th scope="col" className="numeric">
                    Highlights
                  </th>
                </tr>
              </thead>
              <tbody>
                {statistics.byGameDay.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="muted">
                      Keine Highlights für den gewählten Filter.
                    </td>
                  </tr>
                ) : (
                  statistics.byGameDay.map((entry) => {
                    const gameDay = gameDayById.get(entry.gameDayId);
                    return (
                      <tr key={entry.gameDayId}>
                        <td>
                          {gameDay
                            ? `${gameDay.position} – ${gameDay.name}`
                            : `Spieltag ${entry.gameDayId}`}
                        </td>
                        <td className="numeric">{entry.count}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="pdf-export-title">
        <div className="panel__header">
          <div>
            <h2 id="pdf-export-title">PDF-Exporte</h2>
            <p className="muted">
              Die PDFs enthalten immer die vollständige Saison; die Filter oben
              gelten nur für die Statistikansicht. Der Spieltagsbericht enthält
              genau den ausgewählten Spieltag. Die Dateien werden lokal erzeugt
              und über einen Speichern-Dialog abgelegt.
            </p>
          </div>
        </div>

        <div className="export-grid">
          <article className="export-card">
            <h3>Gesamtabrechnung der Saison</h3>
            <p className="muted">
              Mitgliederabrechnung, Spieltagsübersicht, Highlightsummen und
              Gesamtbetrag der gesamten Saison.
            </p>
            <button
              type="button"
              className="button button--primary"
              onClick={() => void handleExport("season-summary")}
              disabled={exporting !== null}
            >
              {exporting === "season-summary"
                ? "PDF wird erzeugt …"
                : "Gesamtabrechnung exportieren"}
            </button>
          </article>

          <article className="export-card">
            <h3>Mitgliederstatistik</h3>
            <p className="muted">
              Soll gesamt und persönliche Highlight-Anzahlen je Mitglied,
              inklusive Aufschlüsselung nach Kategorie und Regel.
            </p>
            <button
              type="button"
              className="button button--primary"
              onClick={() => void handleExport("member-statistics")}
              disabled={exporting !== null}
            >
              {exporting === "member-statistics"
                ? "PDF wird erzeugt …"
                : "Mitgliederstatistik exportieren"}
            </button>
          </article>

          <article className="export-card">
            <h3>Saisonübersicht mit allen Highlights</h3>
            <p className="muted">
              Alle Spieltage und jedes erfasste Highlight mit Werfer, Wert,
              Preisregel und Beitrag.
            </p>
            <button
              type="button"
              className="button button--primary"
              onClick={() => void handleExport("season-highlights")}
              disabled={exporting !== null}
            >
              {exporting === "season-highlights"
                ? "PDF wird erzeugt …"
                : "Highlight-Übersicht exportieren"}
            </button>
          </article>

          <article className="export-card">
            <h3>Spieltagsbericht</h3>
            <p className="muted">
              Abrechnung eines einzelnen Spieltags mit Mitglieder-Soll,
              Highlight-Liste und Gesamtbetrag.
            </p>
            <label className="field field--inline">
              <span>Spieltag auswählen</span>
              <select
                value={effectiveExportGameDayId}
                onChange={(event) =>
                  setSelectedExportGameDayId(event.target.value)
                }
                disabled={overview.gameDays.length === 0 || exporting !== null}
              >
                {overview.gameDays.length === 0 ? (
                  <option value="">Keine Spieltage vorhanden</option>
                ) : (
                  overview.gameDays.map((gameDay) => (
                    <option
                      key={gameDay.gameDayId}
                      value={gameDay.gameDayId}
                    >
                      {gameDay.position} – {gameDay.name}
                    </option>
                  ))
                )}
              </select>
            </label>
            <button
              type="button"
              className="button button--primary"
              onClick={() =>
                void handleExport(
                  "game-day",
                  Number(effectiveExportGameDayId)
                )
              }
              disabled={
                overview.gameDays.length === 0 || exporting !== null
              }
            >
              {exporting === "game-day"
                ? "PDF wird erzeugt …"
                : "Spieltagsbericht exportieren"}
            </button>
          </article>
        </div>

        {exportError ? (
          <p className="notice notice--error" role="alert">
            {exportError}
          </p>
        ) : null}
        {exportMessage ? (
          <p className="notice notice--info" role="status">
            {exportMessage}
          </p>
        ) : null}
      </section>
    </section>
  );
}
