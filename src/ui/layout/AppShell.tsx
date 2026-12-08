import { useState } from "react";
import type { ProfileSession } from "../../application/profile";
import {
  tauriPdfExportAdapter,
  type PdfExportAdapter
} from "../../application/pdfExport";
import type {
  MemberDeletionStrategy,
  RuleDeletionStrategy,
  Season
} from "../../domain";
import { ThemeToggle } from "../components/ThemeToggle";
import { GameDaysPage } from "../pages/GameDaysPage";
import { MembersPage } from "../pages/MembersPage";
import { OverviewPage } from "../pages/OverviewPage";
import { PriceListPage } from "../pages/PriceListPage";
import { describeError } from "../lib/format";
import { APP_VERSION } from "../../version";

type PageId = "overview" | "members" | "price-list" | "game-days";

type SaveState = "saved" | "saving" | "error";

interface NavItem {
  id: PageId;
  label: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Gesamtübersicht", icon: "▦" },
  { id: "members", label: "Mitglieder", icon: "◉" },
  { id: "price-list", label: "Preisliste", icon: "€" },
  { id: "game-days", label: "Spieltage", icon: "▤" }
];

interface AppShellProps {
  session: ProfileSession;
  onCloseProfile: () => void | Promise<void>;
  /** Produktiv die native PDF-Ablage; für Tests austauschbar. */
  pdfExport?: PdfExportAdapter;
}

export function AppShell({
  session,
  onCloseProfile,
  pdfExport = tauriPdfExportAdapter
}: AppShellProps) {
  const [page, setPage] = useState<PageId>("overview");
  const [season, setSeason] = useState<Season>(session.season);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [gameDayToOpen, setGameDayToOpen] = useState<number | null>(null);

  const applyUpdate = async (
    mutator: (current: Season) => Season
  ): Promise<Season> => {
    setSaveState("saving");
    setSaveError(null);
    try {
      const next = await session.update(mutator);
      setSeason(next);
      setSaveState("saved");
      return next;
    } catch (error) {
      setSaveState("error");
      setSaveError(describeError(error));
      throw error;
    }
  };

  const deletePriceRule = async (
    ruleId: number,
    strategy: RuleDeletionStrategy
  ): Promise<Season> => {
    setSaveState("saving");
    setSaveError(null);
    try {
      const next = await session.deletePriceRule(ruleId, strategy);
      setSeason(next);
      setSaveState("saved");
      return next;
    } catch (error) {
      setSaveState("error");
      setSaveError(describeError(error));
      throw error;
    }
  };

  const deleteGameDay = async (gameDayId: number): Promise<Season> => {
    setSaveState("saving");
    setSaveError(null);
    try {
      const next = await session.deleteGameDay(gameDayId);
      setSeason(next);
      setSaveState("saved");
      return next;
    } catch (error) {
      setSaveState("error");
      setSaveError(describeError(error));
      throw error;
    }
  };

  const deleteMember = async (
    memberId: number,
    strategy: MemberDeletionStrategy
  ): Promise<Season> => {
    setSaveState("saving");
    setSaveError(null);
    try {
      const next = await session.deleteMember(memberId, strategy);
      setSeason(next);
      setSaveState("saved");
      return next;
    } catch (error) {
      setSaveState("error");
      setSaveError(describeError(error));
      throw error;
    }
  };

  const statusLabel =
    saveState === "saving"
      ? "Speichert …"
      : saveState === "error"
        ? "Speichern fehlgeschlagen"
        : "Gespeichert";
  const statusClass =
    saveState === "saving"
      ? "status status--saving"
      : saveState === "error"
        ? "status status--error"
        : "status status--ready";

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <span className="brand__mark brand__mark--small" aria-hidden="true">
            H
          </span>
          <div>
            <p className="sidebar__name">Highlightkasse</p>
            <p className="sidebar__version">Version {APP_VERSION}</p>
          </div>
        </div>

        <nav className="sidebar__nav" aria-label="Hauptnavigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={
                page === item.id
                  ? "nav-item nav-item--active"
                  : "nav-item"
              }
              aria-current={page === item.id ? "page" : undefined}
              onClick={() => {
                setGameDayToOpen(null);
                setPage(item.id);
              }}
            >
              <span className="nav-item__icon" aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar__footer">
          <button
            type="button"
            className="button button--sidebar"
            onClick={() => void onCloseProfile()}
            disabled={saveState === "saving"}
            title={
              saveState === "saving"
                ? "Bitte warten, bis der aktuelle Stand gespeichert ist."
                : undefined
            }
          >
            Profil wechseln
          </button>
        </div>
      </aside>

      <div className="shell__main">
        <header className="topbar">
          <div className="topbar__identity">
            <p className="topbar__profile">{season.profile.profileName}</p>
            <p className="topbar__season">
              {season.profile.seasonLabel ?? "Keine Saisonbezeichnung"}
            </p>
          </div>
          <div className="topbar__actions">
            <ThemeToggle />
            <span
              className={statusClass}
              role="status"
              title={saveError ?? undefined}
            >
              <span className="status__dot" aria-hidden="true" />
              {statusLabel}
            </span>
          </div>
        </header>

        <main className="content">
          {page === "overview" ? (
            <OverviewPage
              season={season}
              pdfExport={pdfExport}
              onOpenGameDay={(gameDayId) => {
                setGameDayToOpen(gameDayId);
                setPage("game-days");
              }}
              onOpenPriceList={() => setPage("price-list")}
            />
          ) : null}
          {page === "members" ? (
            <MembersPage
              season={season}
              applyUpdate={applyUpdate}
              deleteMember={deleteMember}
            />
          ) : null}
          {page === "price-list" ? (
            <PriceListPage
              season={season}
              applyUpdate={applyUpdate}
              deletePriceRule={deletePriceRule}
            />
          ) : null}
          {page === "game-days" ? (
            <GameDaysPage
              season={season}
              applyUpdate={applyUpdate}
              deleteGameDay={deleteGameDay}
              initialGameDayId={gameDayToOpen ?? undefined}
              onOpenPriceList={() => setPage("price-list")}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}
