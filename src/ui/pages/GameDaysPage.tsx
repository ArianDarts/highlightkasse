import { useRef, useState, type FormEvent } from "react";
import {
  addGameDay,
  addHighlights,
  calculateGameDayBilling,
  calculateHighlightStatistics,
  CATEGORIES,
  CATEGORY_LABELS,
  deleteHighlight,
  formatEuro,
  formatRange,
  moveGameDay,
  previewDoubleBillingModeChange,
  previewGameDayDeletion,
  previewHighlightValueChange,
  previewNewHighlightRule,
  resolveHighlightPrice,
  setGameDayDoubleBillingMode,
  setGameDayMemberLiability,
  updateDoubleHighlightThrowers,
  updateGameDay,
  updateHighlightValue,
  updateSingleHighlightThrower,
  type Category,
  type DoubleBillingChangePreview,
  type DoubleBillingMode,
  type EventType,
  type GameDay,
  type HighlightEvent,
  type HighlightRulePreview,
  type Member,
  type Season,
  type VenueType
} from "../../domain";
import { Modal } from "../components/Modal";
import { describeError, formatDate } from "../lib/format";

export interface GameDaysPageProps {
  season: Season;
  applyUpdate: (mutator: (season: Season) => Season) => Promise<Season>;
  deleteGameDay: (gameDayId: number) => Promise<Season>;
  onOpenPriceList?: () => void;
  /** Öffnet beim Einhängen direkt einen bestimmten Spieltag. */
  initialGameDayId?: number;
}

const VENUE_LABELS: Record<VenueType, string> = {
  home: "Heim",
  away: "Auswärts"
};

const DOUBLE_MODE_LABELS: Record<DoubleBillingMode, string> = {
  exempt_both: "Option A – beide Werfer befreit",
  half_each: "Option B – Hälfte je Werfer"
};

const CATEGORY_ORDER: Record<Category, number> = {
  highscore: 0,
  highfinish: 1,
  shortleg: 2
};

/** Formularwert für einen historischen Werfer ohne aktiven Mitgliedsbezug. */
const HISTORICAL_THROWER_VALUE = "__historical__";

interface GridFilter {
  memberId: number;
  ruleId: number;
}

interface GameDayFormValues {
  name: string;
  date: string | null;
  opponent: string | null;
  venueType: VenueType | null;
  startTime: string | null;
  note: string | null;
}

interface HighlightFormValues {
  category: Category;
  eventType: EventType;
  numericValue: number;
  /** `null` steht für einen historischen Werfer eines gelöschten Mitglieds. */
  throwerMemberIds: (number | null)[];
  /** Anzahl eigenständiger Ereignisse; im Bearbeiten-Modus immer 1. */
  count: number;
}

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; gameDayId: number }
  | { kind: "delete"; gameDayId: number }
  | {
      kind: "add-highlight";
      gameDayId: number;
    }
  | { kind: "edit-highlight"; gameDayId: number; highlightId: number }
  | { kind: "delete-highlight"; gameDayId: number; highlightId: number }
  | {
      kind: "double-billing";
      gameDayId: number;
      mode: DoubleBillingMode;
      preview: DoubleBillingChangePreview;
    }
  | null;

function sortGameDays(gameDays: readonly GameDay[]): GameDay[] {
  return [...gameDays].sort(
    (a, b) => a.position - b.position || a.id - b.id
  );
}

function sortMembers(members: readonly Member[]): Member[] {
  return [...members].sort(
    (a, b) => a.displayName.localeCompare(b.displayName, "de") || a.id - b.id
  );
}

function liabilityKey(gameDayId: number, memberId: number): string {
  return `${gameDayId}:${memberId}`;
}

function formatDelta(cents: number): string {
  return `${cents > 0 ? "+" : ""}${formatEuro(cents)}`;
}

interface HighlightPriceCellProps {
  highlight: HighlightEvent;
  season: Season;
}

/**
 * Zeigt die tatsächlich gültige Preiszuordnung eines Highlights.
 * Beibehaltene Preise stammen aus einer Momentaufnahme und bleiben auch dann
 * sichtbar, wenn die ursprüngliche Preisregel inzwischen gelöscht wurde.
 */
function HighlightPriceCell({ highlight, season }: HighlightPriceCellProps) {
  const resolved = resolveHighlightPrice(highlight, season.priceRules);
  if (!resolved) {
    return (
      <span className="badge badge--warning">keine gültige Preisregel</span>
    );
  }

  const range =
    resolved.rangeMin !== null && resolved.rangeMax !== null
      ? ` ${resolved.rangeMin}–${resolved.rangeMax}`
      : "";
  const rule =
    resolved.ruleId === null
      ? null
      : season.priceRules.find((candidate) => candidate.id === resolved.ruleId) ??
        null;

  return (
    <span>
      {CATEGORY_LABELS[resolved.category]}
      {range} · {formatEuro(resolved.pricePerPayerCents)}
      {resolved.retained ? (
        <span
          className="badge badge--muted"
          title="Der Preis stammt aus einer früheren Regelzuordnung und bleibt vorübergehend erhalten. Eine spätere vollständige Neuberechnung kann ihn aktualisieren."
        >
          beibehalten
        </span>
      ) : rule && !rule.active ? (
        <span className="badge badge--muted">inaktiv</span>
      ) : null}
    </span>
  );
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function GameDaysPage({
  season,
  applyUpdate,
  deleteGameDay,
  onOpenPriceList,
  initialGameDayId
}: GameDaysPageProps) {
  const [selectedGameDayId, setSelectedGameDayId] = useState<number | null>(
    initialGameDayId ?? null
  );
  const [dialog, setDialog] = useState<DialogState>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gridFilter, setGridFilter] = useState<GridFilter | null>(null);
  const [pendingLiability, setPendingLiability] = useState<
    Record<string, boolean>
  >({});
  const liabilityQueueRef = useRef<Promise<void>>(Promise.resolve());

  const gameDays = sortGameDays(season.gameDays);
  const selectedGameDay =
    selectedGameDayId === null
      ? null
      : season.gameDays.find((gameDay) => gameDay.id === selectedGameDayId) ??
        null;

  const handleCreateGameDay = async (values: GameDayFormValues) => {
    const existingIds = new Set(season.gameDays.map((gameDay) => gameDay.id));
    const next = await applyUpdate((current) =>
      addGameDay(current, {
        name: values.name,
        date: values.date,
        opponent: values.opponent,
        venueType: values.venueType,
        startTime: values.startTime,
        note: values.note
      })
    );
    const created = next.gameDays.find(
      (gameDay) => !existingIds.has(gameDay.id)
    );
    setDialog(null);
    if (created) {
      setSelectedGameDayId(created.id);
      setGridFilter(null);
    }
  };

  const handleEditGameDay = async (
    gameDayId: number,
    values: GameDayFormValues
  ) => {
    await applyUpdate((current) =>
      updateGameDay(current, gameDayId, values)
    );
    setDialog(null);
  };

  const handleDeleteGameDay = async (gameDayId: number) => {
    await deleteGameDay(gameDayId);
    if (selectedGameDayId === gameDayId) {
      setSelectedGameDayId(null);
    }
    setGridFilter(null);
    setDialog(null);
  };

  const handleMoveGameDay = async (
    gameDayId: number,
    direction: -1 | 1
  ) => {
    setActionError(null);
    try {
      await applyUpdate((current) =>
        moveGameDay(current, gameDayId, direction)
      );
    } catch (error) {
      setActionError(describeError(error));
    }
  };

  const handleAddHighlight = async (
    gameDayId: number,
    values: HighlightFormValues
  ) => {
    const firstThrower = values.throwerMemberIds[0];
    const secondThrower = values.throwerMemberIds[1];

    if (values.eventType === "double") {
      if (firstThrower == null || secondThrower == null) {
        throw new Error("Bitte zwei unterschiedliche Werfer auswählen.");
      }
      await applyUpdate((current) =>
        addHighlights(current, {
          gameDayId,
          category: "shortleg",
          eventType: "double",
          numericValue: values.numericValue,
          throwerMemberIds: [firstThrower, secondThrower],
          count: values.count
        })
      );
    } else {
      if (firstThrower == null) {
        throw new Error("Bitte einen Werfer auswählen.");
      }
      await applyUpdate((current) =>
        addHighlights(current, {
          gameDayId,
          category: values.category,
          eventType: "single",
          numericValue: values.numericValue,
          throwerMemberIds: [firstThrower],
          count: values.count
        })
      );
    }
    setDialog(null);
  };

  const handleEditHighlight = async (
    eventId: number,
    values: HighlightFormValues
  ) => {
    await applyUpdate((current) => {
      const existing = current.highlights.find((event) => event.id === eventId);
      const currentThrowerIds =
        existing?.throwers.map((thrower) => thrower.memberId) ?? [];
      const throwersChanged =
        currentThrowerIds.length !== values.throwerMemberIds.length ||
        currentThrowerIds.some(
          (memberId, index) => memberId !== values.throwerMemberIds[index]
        );

      let next = updateHighlightValue(
        current,
        eventId,
        values.numericValue
      );
      // Werfer nur bei tatsächlicher Änderung neu validieren. Sonst würde
      // das Bearbeiten eines historischen Highlights scheitern, dessen
      // Werfer inzwischen archiviert ist, obwohl sich nur der Wert ändert.
      if (throwersChanged) {
        const activeThrowerIds = values.throwerMemberIds.filter(
          (memberId): memberId is number => memberId !== null
        );
        if (activeThrowerIds.length !== values.throwerMemberIds.length) {
          throw new Error(
            "Historische Werfer gelöschter Mitglieder können nicht neu zugeordnet werden."
          );
        }
        next =
          values.eventType === "double"
            ? updateDoubleHighlightThrowers(
                next,
                eventId,
                activeThrowerIds
              )
            : updateSingleHighlightThrower(
                next,
                eventId,
                activeThrowerIds[0]
              );
      }
      return next;
    });
    setDialog(null);
  };

  const handleDeleteHighlight = async (eventId: number) => {
    await applyUpdate((current) => deleteHighlight(current, eventId));
    setDialog(null);
  };

  const applyDoubleBillingMode = async (
    gameDayId: number,
    mode: DoubleBillingMode
  ) => {
    await applyUpdate((current) =>
      setGameDayDoubleBillingMode(current, gameDayId, mode)
    );
    setDialog(null);
  };

  const handleDoubleBillingChange = (
    gameDay: GameDay,
    mode: DoubleBillingMode
  ) => {
    if (mode === gameDay.doubleBillingMode) {
      return;
    }
    setActionError(null);

    const preview = previewDoubleBillingModeChange(season, gameDay.id, mode);
    if (preview.doubleShortlegCount === 0) {
      void applyDoubleBillingMode(gameDay.id, mode).catch((error) => {
        setActionError(describeError(error));
      });
      return;
    }

    setDialog({
      kind: "double-billing",
      gameDayId: gameDay.id,
      mode,
      preview
    });
  };

  const handleLiabilityChange = (
    gameDayId: number,
    memberId: number,
    isLiable: boolean
  ) => {
    const key = liabilityKey(gameDayId, memberId);
    setActionError(null);
    setPendingLiability((current) => ({ ...current, [key]: isLiable }));

    // Änderungen werden nacheinander gespeichert. So kann eine schnelle
    // Folge von Klicks keine bereits gespeicherte Änderung überschreiben.
    const task = liabilityQueueRef.current.then(async () => {
      try {
        await applyUpdate((current) =>
          setGameDayMemberLiability(
            current,
            gameDayId,
            memberId,
            isLiable
          )
        );
      } catch (error) {
        setActionError(describeError(error));
      } finally {
        setPendingLiability((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      }
    });
    liabilityQueueRef.current = task;
  };

  return (
    <section className="page" aria-labelledby="page-title">
      {selectedGameDay ? (
        <GameDayDetailView
          season={season}
          gameDay={selectedGameDay}
          filter={gridFilter}
          onFilterChange={setGridFilter}
          onBack={() => {
            setSelectedGameDayId(null);
            setGridFilter(null);
          }}
          onEdit={() =>
            setDialog({ kind: "edit", gameDayId: selectedGameDay.id })
          }
          onDelete={() =>
            setDialog({ kind: "delete", gameDayId: selectedGameDay.id })
          }
          onAddHighlight={() =>
            setDialog({
              kind: "add-highlight",
              gameDayId: selectedGameDay.id
            })
          }
          onEditHighlight={(highlightId) =>
            setDialog({
              kind: "edit-highlight",
              gameDayId: selectedGameDay.id,
              highlightId
            })
          }
          onDeleteHighlight={(highlightId) =>
            setDialog({
              kind: "delete-highlight",
              gameDayId: selectedGameDay.id,
              highlightId
            })
          }
          onDoubleBillingChange={(mode) =>
            handleDoubleBillingChange(selectedGameDay, mode)
          }
          onLiabilityChange={(memberId, isLiable) =>
            handleLiabilityChange(
              selectedGameDay.id,
              memberId,
              isLiable
            )
          }
          pendingLiability={pendingLiability}
          onOpenPriceList={onOpenPriceList}
        />
      ) : (
        <GameDayListView
          season={season}
          gameDays={gameDays}
          onOpen={(gameDayId) => {
            setSelectedGameDayId(gameDayId);
            setGridFilter(null);
          }}
          onCreate={() => setDialog({ kind: "create" })}
          onEdit={(gameDayId) => setDialog({ kind: "edit", gameDayId })}
          onDelete={(gameDayId) => setDialog({ kind: "delete", gameDayId })}
          onMove={handleMoveGameDay}
        />
      )}

      {actionError ? (
        <p className="notice notice--error" role="alert">
          {actionError}
        </p>
      ) : null}

      {dialog?.kind === "create" ? (
        <GameDayFormDialog
          mode="create"
          onClose={() => setDialog(null)}
          onSubmit={handleCreateGameDay}
        />
      ) : null}

      {dialog?.kind === "edit"
        ? (() => {
            const gameDay = season.gameDays.find(
              (candidate) => candidate.id === dialog.gameDayId
            );
            return gameDay ? (
              <GameDayFormDialog
                mode="edit"
                gameDay={gameDay}
                onClose={() => setDialog(null)}
                onSubmit={(values) =>
                  handleEditGameDay(gameDay.id, values)
                }
              />
            ) : null;
          })()
        : null}

      {dialog?.kind === "delete"
        ? (() => {
            const gameDay = season.gameDays.find(
              (candidate) => candidate.id === dialog.gameDayId
            );
            return gameDay ? (
              <DeleteGameDayDialog
                season={season}
                gameDay={gameDay}
                onClose={() => setDialog(null)}
                onConfirm={() => handleDeleteGameDay(gameDay.id)}
              />
            ) : null;
          })()
        : null}

      {dialog?.kind === "add-highlight" && selectedGameDay ? (
        <HighlightFormDialog
          mode="add"
          season={season}
          onClose={() => setDialog(null)}
          onSubmit={(values) =>
            handleAddHighlight(selectedGameDay.id, values)
          }
        />
      ) : null}

      {dialog?.kind === "edit-highlight" && selectedGameDay
        ? (() => {
            const event = season.highlights.find(
              (candidate) => candidate.id === dialog.highlightId
            );
            return event ? (
              <HighlightFormDialog
                mode="edit"
                season={season}
                event={event}
                onClose={() => setDialog(null)}
                onSubmit={(values) =>
                  handleEditHighlight(event.id, values)
                }
              />
            ) : null;
          })()
        : null}

      {dialog?.kind === "delete-highlight" && selectedGameDay
        ? (() => {
            const event = season.highlights.find(
              (candidate) => candidate.id === dialog.highlightId
            );
            return event ? (
              <DeleteHighlightDialog
                event={event}
                onClose={() => setDialog(null)}
                onConfirm={() => handleDeleteHighlight(event.id)}
              />
            ) : null;
          })()
        : null}

      {dialog?.kind === "double-billing" ? (
        <DoubleBillingDialog
          preview={dialog.preview}
          onClose={() => setDialog(null)}
          onConfirm={() =>
            applyDoubleBillingMode(dialog.gameDayId, dialog.mode)
          }
        />
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Übersicht
// ---------------------------------------------------------------------------

interface GameDayListViewProps {
  season: Season;
  gameDays: readonly GameDay[];
  onOpen: (gameDayId: number) => void;
  onCreate: () => void;
  onEdit: (gameDayId: number) => void;
  onDelete: (gameDayId: number) => void;
  onMove: (gameDayId: number, direction: -1 | 1) => void;
}

function GameDayListView({
  season,
  gameDays,
  onOpen,
  onCreate,
  onEdit,
  onDelete,
  onMove
}: GameDayListViewProps) {
  return (
    <>
      <header className="page__header page__header--row">
        <div>
          <p className="eyebrow">Saison</p>
          <h1 id="page-title">Spieltage</h1>
          <p className="muted">
            Ligaspieltage anlegen und Highlights erfassen. Es gibt bewusst
            keinen Status „offen“ oder „abgeschlossen“.
          </p>
        </div>
        <button
          type="button"
          className="button button--primary"
          onClick={onCreate}
        >
          Spieltag erstellen
        </button>
      </header>

      {gameDays.length === 0 ? (
        <div className="empty-panel">
          <span className="empty-panel__mark" aria-hidden="true">
            ▤
          </span>
          <h2>Noch keine Spieltage</h2>
          <p className="muted">
            Legen Sie den ersten Spieltag an. Nur der Name ist Pflicht; Datum,
            Gegner, Spielort, Uhrzeit und Notiz sind optional.
          </p>
          <button
            type="button"
            className="button button--primary"
            onClick={onCreate}
          >
            Spieltag erstellen
          </button>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col" className="numeric">
                  Nr.
                </th>
                <th scope="col">Name</th>
                <th scope="col">Datum</th>
                <th scope="col">Gegner</th>
                <th scope="col">Spielort</th>
                <th scope="col">Uhrzeit</th>
                <th scope="col" className="numeric">
                  Gesamt
                </th>
                <th scope="col" className="numeric">
                  Highlights
                </th>
                <th scope="col">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {gameDays.map((gameDay, index) => {
                const billing = calculateGameDayBilling(
                  gameDay,
                  season.gameDayMembers,
                  season.highlights,
                  season.priceRules
                );

                return (
                  <tr key={gameDay.id}>
                    <td className="numeric">{gameDay.position}</td>
                    <td>
                      <span className="table-primary">{gameDay.name}</span>
                      {billing.incomplete ? (
                        <span className="table-subtext">
                          Summe unvollständig (keine gültige Preisregel)
                        </span>
                      ) : null}
                    </td>
                    <td>{formatDate(gameDay.date)}</td>
                    <td>{gameDay.opponent ?? "—"}</td>
                    <td>
                      {gameDay.venueType
                        ? VENUE_LABELS[gameDay.venueType]
                        : "—"}
                    </td>
                    <td>{gameDay.startTime ?? "—"}</td>
                    <td className="numeric">
                      {formatEuro(billing.totalCents)}
                    </td>
                    <td className="numeric">{billing.highlightCount}</td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          onClick={() => onOpen(gameDay.id)}
                        >
                          Öffnen
                        </button>
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          aria-label={`${gameDay.name} bearbeiten`}
                          onClick={() => onEdit(gameDay.id)}
                        >
                          Bearbeiten
                        </button>
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          aria-label={`${gameDay.name} löschen`}
                          onClick={() => onDelete(gameDay.id)}
                        >
                          Löschen
                        </button>
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          aria-label={`${gameDay.name} nach oben verschieben`}
                          disabled={index === 0}
                          onClick={() => onMove(gameDay.id, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          aria-label={`${gameDay.name} nach unten verschieben`}
                          disabled={index === gameDays.length - 1}
                          onClick={() => onMove(gameDay.id, 1)}
                        >
                          ↓
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Detailansicht
// ---------------------------------------------------------------------------

interface GameDayDetailViewProps {
  season: Season;
  gameDay: GameDay;
  filter: GridFilter | null;
  onFilterChange: (filter: GridFilter | null) => void;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddHighlight: () => void;
  onEditHighlight: (highlightId: number) => void;
  onDeleteHighlight: (highlightId: number) => void;
  onDoubleBillingChange: (mode: DoubleBillingMode) => void;
  onLiabilityChange: (memberId: number, isLiable: boolean) => void;
  pendingLiability: Readonly<Record<string, boolean>>;
  onOpenPriceList?: () => void;
}

function GameDayDetailView({
  season,
  gameDay,
  filter,
  onFilterChange,
  onBack,
  onEdit,
  onDelete,
  onAddHighlight,
  onEditHighlight,
  onDeleteHighlight,
  onDoubleBillingChange,
  onLiabilityChange,
  pendingLiability,
  onOpenPriceList
}: GameDayDetailViewProps) {
  const billing = calculateGameDayBilling(
    gameDay,
    season.gameDayMembers,
    season.highlights,
    season.priceRules
  );
  const statistics = calculateHighlightStatistics(season, {
    gameDayId: gameDay.id
  });
  const dayHighlights = season.highlights
    .filter((highlight) => highlight.gameDayId === gameDay.id)
    .sort((a, b) => a.id - b.id);
  const doubleHighlights = dayHighlights.filter(
    (highlight) => highlight.eventType === "double"
  );
  const daySnapshots = season.gameDayMembers.filter(
    (snapshot) => snapshot.gameDayId === gameDay.id
  );
  const memberById = new Map(
    season.members.map((member) => [member.id, member])
  );
  const snapshotByMember = new Map(
    daySnapshots.map((snapshot) => [snapshot.memberId, snapshot])
  );

  const rules = [...season.priceRules].sort(
    (a, b) =>
      CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] ||
      a.rangeMin - b.rangeMin ||
      a.rangeMax - b.rangeMax ||
      a.id - b.id
  );

  const gridMemberIds = new Set<number>();
  for (const snapshot of daySnapshots) {
    const member = memberById.get(snapshot.memberId);
    if (member?.status === "active") {
      gridMemberIds.add(member.id);
    }
  }
  for (const highlight of dayHighlights) {
    for (const thrower of highlight.throwers) {
      if (thrower.memberId === null) {
        continue;
      }
      const member = memberById.get(thrower.memberId);
      if (member?.status === "active") {
        gridMemberIds.add(member.id);
      }
    }
  }
  const gridMembers = [...gridMemberIds]
    .map((memberId) => {
      const member = memberById.get(memberId);
      const snapshot = snapshotByMember.get(memberId);
      return {
        id: memberId,
        name:
          snapshot?.displayNameSnapshot ??
          member?.displayName ??
          `Mitglied ${memberId}`
      };
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "de") || a.id - b.id
    );

  const cellCount = (memberId: number, ruleId: number) =>
    dayHighlights.filter(
      (highlight) =>
        highlight.ruleId === ruleId &&
        highlight.throwers.some((thrower) => thrower.memberId === memberId)
    ).length;

  const billingRows = daySnapshots
    .map((snapshot) => {
      const member = memberById.get(snapshot.memberId);
      return {
        memberId: snapshot.memberId,
        name: snapshot.displayNameSnapshot,
        liable: snapshot.isLiable,
        archived: member?.status === "archived",
        amountCents:
          billing.memberTotals.find(
            (entry) => entry.memberId === snapshot.memberId
          )?.cents ?? 0,
        highlightCount:
          statistics.byThrower.find(
            (entry) => entry.memberId === snapshot.memberId
          )?.count ?? 0
      };
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "de") || a.memberId - b.memberId
    );

  const unassignedCount = billing.unassignedEventIds.length;

  const filteredHighlights = filter
    ? dayHighlights.filter(
        (highlight) =>
          highlight.ruleId === filter.ruleId &&
          highlight.throwers.some(
            (thrower) => thrower.memberId === filter.memberId
          )
      )
    : dayHighlights;

  const filterMember = filter ? memberById.get(filter.memberId) : null;
  const filterMemberName = filter
    ? snapshotByMember.get(filter.memberId)?.displayNameSnapshot ??
      filterMember?.displayName ??
      `Mitglied ${filter.memberId}`
    : "";
  const filterRule = filter
    ? rules.find((rule) => rule.id === filter.ruleId) ?? null
    : null;

  const metaParts = [
    formatDate(gameDay.date),
    gameDay.opponent,
    gameDay.venueType ? VENUE_LABELS[gameDay.venueType] : null,
    gameDay.startTime
  ].filter((part): part is string => Boolean(part) && part !== "—");

  return (
    <>
      <header className="page__header page__header--row">
        <div>
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={onBack}
          >
            ← Zur Spieltagsübersicht
          </button>
          <p className="eyebrow">Spieltag {gameDay.position}</p>
          <h1 id="page-title">{gameDay.name}</h1>
          <p className="muted">
            {metaParts.length > 0
              ? metaParts.join(" · ")
              : "Keine weiteren Angaben"}
          </p>
          {gameDay.note ? (
            <p className="muted">{gameDay.note}</p>
          ) : null}
        </div>
        <div className="table-actions">
          <button
            type="button"
            className="button button--ghost"
            onClick={onEdit}
          >
            Spieltag bearbeiten
          </button>
          <button
            type="button"
            className="button button--danger"
            onClick={onDelete}
          >
            Spieltag löschen
          </button>
        </div>
      </header>

      <div className="summary-cards">
        <div className="summary-card">
          <span>Gesamtbetrag</span>
          <strong>{formatEuro(billing.totalCents)}</strong>
        </div>
        <div className="summary-card">
          <span>Highlights</span>
          <strong>{billing.highlightCount}</strong>
        </div>
        <div className="summary-card">
          <span>Doppel-Shortlegs</span>
          <strong>{statistics.doubleShortlegs}</strong>
        </div>
        <div className="summary-card">
          <span>Beitragspflichtige</span>
          <strong>{daySnapshots.filter((snapshot) => snapshot.isLiable).length}</strong>
        </div>
      </div>

      {unassignedCount > 0 ? (
        <div className="notice notice--warning" role="status">
          <strong>
            {unassignedCount === 1
              ? "1 Highlight hat keine gültige Preisregel."
              : `${unassignedCount} Highlights haben keine gültige Preisregel.`}
          </strong>
          <span>
            Diese Highlights erzeugen keinen Beitrag. Die betroffenen Summen
            sind unvollständig.
          </span>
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
      ) : null}

      <section className="panel" aria-labelledby="events-title">
        <div className="panel__header panel__header--row">
          <div>
            <h2 id="events-title">Erfasste Highlights</h2>
            <p className="muted">
              Die Ereignisliste ist die primäre Erfassungs- und
              Bearbeitungsoberfläche.
            </p>
          </div>
          <button
            type="button"
            className="button button--primary"
            onClick={onAddHighlight}
          >
            Highlight hinzufügen
          </button>
        </div>

        {filter ? (
          <div className="filter-chip">
            <span>
              Filter: <strong>{filterMemberName}</strong>
              {filterRule
                ? ` · ${CATEGORY_LABELS[filterRule.category]} ${formatRange(
                    filterRule
                  )}`
                : ""}
            </span>
            <button
              type="button"
              className="button button--ghost button--small"
              onClick={() => onFilterChange(null)}
            >
              Filter aufheben
            </button>
          </div>
        ) : null}

        {filteredHighlights.length === 0 ? (
          <p className="muted">
            {filter
              ? "Keine Ereignisse für den gewählten Filter."
              : "Noch keine Highlights an diesem Spieltag erfasst."}
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Werfer</th>
                  <th scope="col">Kategorie</th>
                  <th scope="col">Preisregel</th>
                  <th scope="col" className="numeric">
                    Wert
                  </th>
                  <th scope="col">Art</th>
                  <th scope="col">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {filteredHighlights.map((highlight) => {
                  return (
                    <tr key={highlight.id}>
                      <td>
                        <span className="table-primary">
                          {highlight.throwers
                            .map((thrower) => thrower.displayNameSnapshot)
                            .join(" & ")}
                        </span>
                        {highlight.throwers.some(
                          (thrower) => thrower.memberId === null
                        ) ? (
                          <span className="table-subtext">
                            historische Werfer (Mitglied gelöscht)
                          </span>
                        ) : null}
                      </td>
                      <td>{CATEGORY_LABELS[highlight.category]}</td>
                      <td>
                        <HighlightPriceCell
                          highlight={highlight}
                          season={season}
                        />
                      </td>
                      <td className="numeric">{highlight.numericValue}</td>
                      <td>
                        {highlight.eventType === "double"
                          ? "Doppel-Shortleg"
                          : "Einzel"}
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="button button--ghost button--small"
                            aria-label={`Highlight ${highlight.id} bearbeiten`}
                            onClick={() => onEditHighlight(highlight.id)}
                          >
                            Bearbeiten
                          </button>
                          <button
                            type="button"
                            className="button button--ghost button--small"
                            aria-label={`Highlight ${highlight.id} löschen`}
                            onClick={() => onDeleteHighlight(highlight.id)}
                          >
                            Löschen
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="grid-title">
        <div className="panel__header">
          <div>
            <h2 id="grid-title">Mitglieder-Highlight-Raster</h2>
            <p className="muted">
              Abgeleitete Übersicht aus den Ereignissen. Ein Klick auf eine
              Zelle filtert die Ereignisliste.
            </p>
          </div>
        </div>

        {rules.length === 0 ? (
          <div className="empty-panel empty-panel--compact">
            <h2>Noch keine Preisregeln</h2>
            <p className="muted">
              Ohne Preisregeln können Highlights erfasst, aber nicht abgerechnet
              werden. Legen Sie zuerst Regeln in der Preisliste an.
            </p>
            {onOpenPriceList ? (
              <button
                type="button"
                className="button button--primary"
                onClick={onOpenPriceList}
              >
                Zur Preisliste
              </button>
            ) : null}
          </div>
        ) : gridMembers.length === 0 ? (
          <p className="muted">
            Für diesen Spieltag sind keine aktiven Mitglieder im Raster
            enthalten.
          </p>
        ) : (
          <div className="table-wrap">
            <table
              className="data-table grid-table"
              aria-label="Mitglieder-Highlight-Raster"
            >
              <thead>
                <tr>
                  <th scope="col">Regel</th>
                  {gridMembers.map((member) => (
                    <th key={member.id} scope="col" className="numeric">
                      {member.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <th scope="row" className="grid-table__rowhead">
                      {CATEGORY_LABELS[rule.category]} {formatRange(rule)}
                      {rule.active ? null : (
                        <span className="badge badge--muted">inaktiv</span>
                      )}
                    </th>
                    {gridMembers.map((member) => {
                      const count = cellCount(member.id, rule.id);
                      return (
                        <td key={member.id} className="numeric">
                          <button
                            type="button"
                            className={
                              count > 0
                                ? "grid-cell grid-cell--filled"
                                : "grid-cell"
                            }
                            aria-label={`${member.name}: ${CATEGORY_LABELS[rule.category]} ${formatRange(
                              rule
                            )} – ${count} ${count === 1 ? "Highlight" : "Highlights"}`}
                            onClick={() =>
                              onFilterChange({
                                memberId: member.id,
                                ruleId: rule.id
                              })
                            }
                          >
                            {count}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="double-shortlegs-title">
        <div className="panel__header">
          <div>
            <h2 id="double-shortlegs-title">Doppel-Shortlegs</h2>
            <p className="muted">
              Ein Doppel-Shortleg ist genau ein Ereignis mit zwei
              unterschiedlichen Werfern. Es wird nicht als zwei
              Einzel-Shortlegs gezählt.
            </p>
            <p className="hint">
              Doppel-Shortlegs werden über „Highlight hinzufügen“ mit der Art
              „Doppel-Shortleg“ erfasst.
            </p>
          </div>
        </div>

        {doubleHighlights.length === 0 ? (
          <p className="muted">
            Noch keine Doppel-Shortlegs an diesem Spieltag erfasst.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table" aria-label="Doppel-Shortlegs">
              <thead>
                <tr>
                  <th scope="col">Preisregel</th>
                  <th scope="col" className="numeric">
                    Wert
                  </th>
                  <th scope="col">Werfer 1</th>
                  <th scope="col">Werfer 2</th>
                  <th scope="col">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {doubleHighlights.map((highlight) => {
                  return (
                    <tr key={highlight.id}>
                      <td>
                        <HighlightPriceCell
                          highlight={highlight}
                          season={season}
                        />
                      </td>
                      <td className="numeric">{highlight.numericValue}</td>
                      <td>
                        {highlight.throwers[0]?.displayNameSnapshot ?? "—"}
                        {highlight.throwers[0]?.memberId === null ? (
                          <span className="table-subtext">
                            historischer Werfer
                          </span>
                        ) : null}
                      </td>
                      <td>
                        {highlight.throwers[1]?.displayNameSnapshot ?? "—"}
                        {highlight.throwers[1]?.memberId === null ? (
                          <span className="table-subtext">
                            historischer Werfer
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="button button--ghost button--small"
                            aria-label={`Doppel-Shortleg ${highlight.id} bearbeiten`}
                            onClick={() => onEditHighlight(highlight.id)}
                          >
                            Bearbeiten
                          </button>
                          <button
                            type="button"
                            className="button button--ghost button--small"
                            aria-label={`Doppel-Shortleg ${highlight.id} löschen`}
                            onClick={() => onDeleteHighlight(highlight.id)}
                          >
                            Löschen
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="billing-title">
        <div className="panel__header">
          <div>
            <h2 id="billing-title">Beitragspflicht je Mitglied</h2>
            <p className="muted">
              Sollbeträge des Spieltags. Archivierte Mitglieder bleiben
              entsprechend ihrer Austrittsoption enthalten.
            </p>
          </div>
        </div>

        {billingRows.length === 0 ? (
          <p className="muted">
            Dieser Spieltag enthält keine Mitglieder-Snapshots.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Mitglied</th>
                  <th scope="col">Beitragspflicht</th>
                  <th scope="col" className="numeric">
                    Soll
                  </th>
                  <th scope="col" className="numeric">
                    Eigene Highlights
                  </th>
                </tr>
              </thead>
              <tbody>
                {billingRows.map((row) => (
                  <tr key={row.memberId}>
                    <td>
                      <span className="table-primary">{row.name}</span>
                      {row.archived ? (
                        <span className="table-subtext">ehemaliges Mitglied</span>
                      ) : null}
                    </td>
                    <td>
                      <span
                        className={
                          row.liable
                            ? "badge badge--active"
                            : "badge badge--muted"
                        }
                      >
                        {row.liable ? "beitragspflichtig" : "nicht beitragspflichtig"}
                      </span>
                    </td>
                    <td className="numeric">
                      {formatEuro(row.amountCents)}
                    </td>
                    <td className="numeric">{row.highlightCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="double-billing-title">
        <div className="panel__header">
          <div>
            <h2 id="double-billing-title">Doppel-Shortleg-Abrechnung</h2>
            <p className="muted">
              Gilt ausschließlich für alle Doppel-Shortlegs dieses Spieltags.
              Die Auswahl wird als Voreinstellung für danach angelegte
              Spieltage übernommen.
            </p>
          </div>
        </div>

        <div className="radio-list">
          {(
            ["exempt_both", "half_each"] as const
          ).map((mode) => (
            <label
              key={mode}
              className={
                gameDay.doubleBillingMode === mode
                  ? "radio-card radio-card--selected"
                  : "radio-card"
              }
            >
              <input
                type="radio"
                name={`double-mode-${gameDay.id}`}
                value={mode}
                checked={gameDay.doubleBillingMode === mode}
                onChange={() => onDoubleBillingChange(mode)}
              />
              <span>
                <strong>{DOUBLE_MODE_LABELS[mode]}</strong>
                <span className="radio-card__hint">
                  {mode === "exempt_both"
                    ? "Beide Werfer sind vollständig beitragsfrei; die übrigen beitragspflichtigen Mitglieder zahlen den vollen Preis."
                    : "Beide Werfer zahlen jeweils die aufgerundete Hälfte des Preises; die übrigen beitragspflichtigen Mitglieder zahlen den vollen Preis."}
                </span>
              </span>
            </label>
          ))}
        </div>

        {statistics.doubleShortlegs > 0 ? (
          <p className="hint">
            Eine Änderung berechnet die {statistics.doubleShortlegs}{" "}
            {statistics.doubleShortlegs === 1
              ? "vorhandene Doppel-Shortleg"
              : "vorhandenen Doppel-Shortlegs"}{" "}
            dieses Spieltags neu. Die Auswirkung wird vor dem Speichern
            angezeigt.
          </p>
        ) : null}
      </section>

      <section className="panel" aria-labelledby="liability-title">
        <div className="panel__header">
          <div>
            <h2 id="liability-title">Beitragspflicht an diesem Spieltag</h2>
            <p className="muted">
              Gilt ausschließlich für diesen Spieltag. Nicht beitragspflichtige
              Mitglieder zahlen keinen Beitrag, können aber weiterhin als
              Werfer Highlights erzielen.
            </p>
          </div>
        </div>

        {billingRows.length === 0 ? (
          <p className="muted">
            Dieser Spieltag enthält keine Mitglieder-Snapshots.
          </p>
        ) : (
          <ul className="checkbox-list">
            {billingRows.map((row) => {
              const key = liabilityKey(gameDay.id, row.memberId);
              const pending = pendingLiability[key];
              return (
                <li key={row.memberId}>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={pending ?? row.liable}
                      disabled={pending !== undefined}
                      onChange={(event) =>
                        onLiabilityChange(row.memberId, event.target.checked)
                      }
                    />
                    <span>
                      <span className="table-primary">{row.name}</span>
                      {row.archived ? (
                        <span className="table-subtext">
                          ehemaliges Mitglied
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Dialoge
// ---------------------------------------------------------------------------

interface GameDayFormDialogProps {
  mode: "create" | "edit";
  gameDay?: GameDay;
  onClose: () => void;
  onSubmit: (values: GameDayFormValues) => Promise<void>;
}

function GameDayFormDialog({
  mode,
  gameDay,
  onClose,
  onSubmit
}: GameDayFormDialogProps) {
  const [name, setName] = useState(gameDay?.name ?? "");
  const [date, setDate] = useState(gameDay?.date ?? "");
  const [opponent, setOpponent] = useState(gameDay?.opponent ?? "");
  const [venueType, setVenueType] = useState<VenueType | "">(
    gameDay?.venueType ?? ""
  );
  const [startTime, setStartTime] = useState(gameDay?.startTime ?? "");
  const [note, setNote] = useState(gameDay?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (name.trim().length === 0) {
      setError("Der Spieltagsname ist Pflicht.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        date: optionalText(date),
        opponent: optionalText(opponent),
        venueType: venueType === "" ? null : venueType,
        startTime: optionalText(startTime),
        note: optionalText(note)
      });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={mode === "create" ? "Spieltag erstellen" : "Spieltag bearbeiten"}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            onClick={onClose}
            disabled={submitting}
          >
            Abbrechen
          </button>
          <button
            type="submit"
            form="game-day-form"
            className="button button--primary"
            disabled={submitting}
          >
            {mode === "create" ? "Spieltag erstellen" : "Änderungen speichern"}
          </button>
        </>
      }
    >
      <form id="game-day-form" className="form" onSubmit={handleSubmit}>
        <label className="field">
          <span>
            Name <span aria-hidden="true">*</span>
          </span>
          <input
            autoFocus
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="z. B. Heimspiel gegen DC Musterstadt"
          />
        </label>

        <div className="form-row">
          <label className="field">
            <span>Datum (optional)</span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Uhrzeit (optional)</span>
            <input
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
            />
          </label>
        </div>

        <div className="form-row">
          <label className="field">
            <span>Gegner (optional)</span>
            <input
              value={opponent}
              onChange={(event) => setOpponent(event.target.value)}
              placeholder="z. B. DC Musterstadt"
            />
          </label>
          <label className="field">
            <span>Spielort (optional)</span>
            <select
              value={venueType}
              onChange={(event) =>
                setVenueType(event.target.value as VenueType | "")
              }
            >
              <option value="">Keine Angabe</option>
              <option value="home">Heim</option>
              <option value="away">Auswärts</option>
            </select>
          </label>
        </div>

        <label className="field">
          <span>Notiz (optional)</span>
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Optionale Angaben zum Spieltag"
          />
        </label>

        <p className="hint">
          Nur der Name ist Pflicht. Mehrere Spieltage dürfen denselben Namen
          haben. Es gibt keinen Status „offen“ oder „abgeschlossen“.
        </p>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

interface DeleteGameDayDialogProps {
  season: Season;
  gameDay: GameDay;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function DeleteGameDayDialog({
  season,
  gameDay,
  onClose,
  onConfirm
}: DeleteGameDayDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const preview = previewGameDayDeletion(season, gameDay.id);
  const canDelete = !preview.hasData || acknowledged;

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm();
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Spieltag löschen: ${gameDay.name}`}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            onClick={onClose}
            disabled={submitting}
          >
            Abbrechen
          </button>
          <button
            type="button"
            className="button button--danger"
            onClick={handleConfirm}
            disabled={!canDelete || submitting}
          >
            Endgültig löschen
          </button>
        </>
      }
    >
      {preview.hasData ? (
        <>
          <div className="notice notice--warning" role="alert">
            <strong>
              Dieser Spieltag enthält {preview.highlightCount}{" "}
              {preview.highlightCount === 1 ? "Highlight" : "Highlights"}
              {preview.doubleShortlegCount > 0
                ? ` (davon ${preview.doubleShortlegCount} ${
                    preview.doubleShortlegCount === 1
                      ? "Doppel-Shortleg"
                      : "Doppel-Shortlegs"
                  })`
                : ""}
              .
            </strong>
            <span>
              Beim Löschen werden der Spieltag, seine Mitglieds-Snapshots,
              alle Highlights und Werferzuordnungen endgültig entfernt. Es gibt
              kein Archiv und keine Wiederherstellung.
            </span>
          </div>

          <dl className="summary-grid">
            <div>
              <dt>Gesamtbetrag des Spieltags</dt>
              <dd>{formatEuro(preview.totalCents)}</dd>
            </div>
            <div>
              <dt>Mitglieds-Snapshots</dt>
              <dd>{preview.snapshotCount}</dd>
            </div>
          </dl>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />
            Ich verstehe, dass die Daten endgültig gelöscht werden.
          </label>
        </>
      ) : (
        <p>
          Dieser Spieltag enthält keine Highlights. Er wird mit seinen
          Mitglieds-Snapshots endgültig gelöscht. Es gibt kein Archiv und keine
          Wiederherstellung.
        </p>
      )}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

interface HighlightFormDialogProps {
  mode: "add" | "edit";
  season: Season;
  event?: HighlightEvent;
  onClose: () => void;
  onSubmit: (values: HighlightFormValues) => Promise<void>;
}

function HighlightFormDialog({
  mode,
  season,
  event,
  onClose,
  onSubmit
}: HighlightFormDialogProps) {
  const [category, setCategory] = useState<Category>(
    event?.category ?? "highscore"
  );
  const [eventType, setEventType] = useState<EventType>(
    event?.eventType ?? "single"
  );
  const [valueInput, setValueInput] = useState(
    event ? String(event.numericValue) : ""
  );
  const [thrower1, setThrower1] = useState(
    event?.throwers[0]
      ? event.throwers[0].memberId === null
        ? HISTORICAL_THROWER_VALUE
        : String(event.throwers[0].memberId)
      : ""
  );
  const [thrower2, setThrower2] = useState(
    event?.throwers[1]
      ? event.throwers[1].memberId === null
        ? HISTORICAL_THROWER_VALUE
        : String(event.throwers[1].memberId)
      : ""
  );
  const [countInput, setCountInput] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hasHistoricalThrowers =
    event?.throwers.some((thrower) => thrower.memberId === null) ?? false;

  const activeMembers = sortMembers(
    season.members.filter((member) => member.status === "active")
  );
  const currentThrowerIds = event
    ? event.throwers.map((thrower) => thrower.memberId)
    : [];
  const selectableMembers = [...activeMembers];
  for (const memberId of currentThrowerIds) {
    if (!selectableMembers.some((member) => member.id === memberId)) {
      const member = season.members.find(
        (candidate) => candidate.id === memberId
      );
      if (member) {
        selectableMembers.push(member);
      }
    }
  }

  const isShortleg = category === "shortleg";
  const effectiveEventType: EventType = isShortleg ? eventType : "single";

  const parsedValue =
    valueInput.trim().length === 0 ? null : Number(valueInput);
  const valueValid =
    parsedValue !== null &&
    Number.isInteger(parsedValue) &&
    parsedValue >= 0;

  const parsedCount = Number(countInput);
  const countValid = Number.isInteger(parsedCount) && parsedCount >= 1;

  let rulePreview: HighlightRulePreview | null = null;
  let previewError: string | null = null;
  if (valueValid) {
    try {
      rulePreview =
        mode === "add"
          ? previewNewHighlightRule(season, category, parsedValue)
          : previewHighlightValueChange(season, event!.id, parsedValue);
    } catch (caught) {
      previewError = describeError(caught);
    }
  }

  const handleCategoryChange = (nextCategory: Category) => {
    setCategory(nextCategory);
    if (nextCategory !== "shortleg") {
      setEventType("single");
      setThrower2("");
    }
  };

  const handleSubmit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    setError(null);

    if (!valueValid || parsedValue === null) {
      setError(
        "Der Highlight-Wert muss eine nicht negative ganze Zahl sein."
      );
      return;
    }

    if (mode === "add" && !countValid) {
      setError("Die Anzahl muss eine positive ganze Zahl sein.");
      return;
    }

    const rawThrowerValues =
      effectiveEventType === "double"
        ? [thrower1, thrower2]
        : [thrower1];
    const throwerIds: (number | null)[] = rawThrowerValues.map((value) =>
      value === HISTORICAL_THROWER_VALUE ? null : Number(value)
    );

    if (
      throwerIds.some(
        (memberId) =>
          memberId !== null &&
          (!Number.isInteger(memberId) || memberId <= 0)
      )
    ) {
      setError(
        effectiveEventType === "double"
          ? "Bitte zwei unterschiedliche Werfer auswählen."
          : "Bitte einen Werfer auswählen."
      );
      return;
    }

    if (mode === "add" && throwerIds.some((memberId) => memberId === null)) {
      setError("Historische Werfer können nicht neu ausgewählt werden.");
      return;
    }

    if (
      effectiveEventType === "double" &&
      throwerIds[0] !== null &&
      throwerIds[0] === throwerIds[1]
    ) {
      setError("Derselbe Spieler darf nicht beide Werferpositionen belegen.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        category,
        eventType: effectiveEventType,
        numericValue: parsedValue,
        throwerMemberIds: throwerIds,
        count: mode === "add" ? parsedCount : 1
      });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const memberName = (memberId: number) =>
    season.members.find((member) => member.id === memberId)?.displayName ??
    `Mitglied ${memberId}`;

  return (
    <Modal
      title={
        mode === "add" ? "Highlight hinzufügen" : "Highlight bearbeiten"
      }
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            onClick={onClose}
            disabled={submitting}
          >
            Abbrechen
          </button>
          <button
            type="submit"
            form="highlight-form"
            className="button button--primary"
            disabled={submitting}
          >
            {mode === "add" ? "Highlight hinzufügen" : "Änderungen speichern"}
          </button>
        </>
      }
    >
      <form id="highlight-form" className="form" onSubmit={handleSubmit} noValidate>
        {mode === "add" ? (
          <label className="field">
            <span>
              Kategorie <span aria-hidden="true">*</span>
            </span>
            <select
              value={category}
              onChange={(event) =>
                handleCategoryChange(event.target.value as Category)
              }
            >
              {CATEGORIES.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {CATEGORY_LABELS[candidate]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="muted">
            Kategorie: <strong>{CATEGORY_LABELS[category]}</strong>
          </p>
        )}

        {isShortleg ? (
          mode === "add" ? (
            <label className="field">
              <span>Art</span>
              <select
                value={effectiveEventType}
                onChange={(event) =>
                  setEventType(event.target.value as EventType)
                }
              >
                <option value="single">Einzel-Shortleg</option>
                <option value="double">Doppel-Shortleg (zwei Werfer)</option>
              </select>
            </label>
          ) : (
            <p className="muted">
              Art:{" "}
              <strong>
                {effectiveEventType === "double"
                  ? "Doppel-Shortleg (zwei Werfer)"
                  : "Einzel-Shortleg"}
              </strong>
            </p>
          )
        ) : null}

        <label className="field">
          <span>
            Wert <span aria-hidden="true">*</span>
          </span>
          <input
            autoFocus={mode === "add"}
            inputMode="numeric"
            value={valueInput}
            onChange={(event) => setValueInput(event.target.value)}
            placeholder={
              category === "highscore"
                ? "z. B. 180"
                : category === "highfinish"
                  ? "z. B. 110"
                  : "z. B. 17"
            }
          />
        </label>

        {hasHistoricalThrowers ? (
          <div className="form-row">
            {event?.throwers.map((thrower, index) => (
              <div className="field" key={`${thrower.throwerOrder}-${index}`}>
                <span>
                  {effectiveEventType === "double"
                    ? `Werfer ${index + 1}`
                    : "Werfer"}
                </span>
                <p className="table-primary">
                  {thrower.displayNameSnapshot}
                </p>
                {thrower.memberId === null ? (
                  <span className="table-subtext">
                    historischer Werfer (Mitglied gelöscht)
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="form-row">
            <label className="field">
              <span>
                {effectiveEventType === "double" ? "Werfer 1" : "Werfer"}{" "}
                <span aria-hidden="true">*</span>
              </span>
              <select
                value={thrower1}
                onChange={(event) => setThrower1(event.target.value)}
              >
                <option value="">Bitte wählen</option>
                {selectableMembers.map((member) => (
                  <option
                    key={member.id}
                    value={member.id}
                    disabled={
                      effectiveEventType === "double" &&
                      String(member.id) === thrower2
                    }
                  >
                    {member.displayName}
                    {member.status === "archived" ? " (ehemalig)" : ""}
                  </option>
                ))}
              </select>
            </label>

            {effectiveEventType === "double" ? (
              <label className="field">
                <span>
                  Werfer 2 <span aria-hidden="true">*</span>
                </span>
                <select
                  value={thrower2}
                  onChange={(event) => setThrower2(event.target.value)}
                >
                  <option value="">Bitte wählen</option>
                  {selectableMembers.map((member) => (
                    <option
                      key={member.id}
                      value={member.id}
                      disabled={String(member.id) === thrower1}
                    >
                      {member.displayName}
                      {member.status === "archived" ? " (ehemalig)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        )}

        {hasHistoricalThrowers ? (
          <p className="hint">
            Historische Werfer gelöschter Mitglieder bleiben sichtbar, können
            aber nicht erneut als aktive Werfer ausgewählt werden. Der Wert des
            Highlights kann weiterhin bearbeitet werden.
          </p>
        ) : null}

        {!hasHistoricalThrowers &&
        effectiveEventType === "double" &&
        thrower1 &&
        thrower2 ? (
          <p className="hint">
            {memberName(Number(thrower1))} und {memberName(Number(thrower2))}{" "}
            bilden gemeinsam ein Doppel-Shortleg. Es wird als ein Ereignis
            gezählt.
          </p>
        ) : null}

        {rulePreview?.rule ? (
          <p className="notice notice--info">
            Preiszuordnung:{" "}
            <strong>
              {CATEGORY_LABELS[rulePreview.rule.category]}{" "}
              {formatRange(rulePreview.rule)}
            </strong>{" "}
            · {formatEuro(rulePreview.rule.pricePerPayerCents)} pro
            beitragspflichtigem Mitglied
            {rulePreview.rule.active ? "" : " (inaktive Regel)"}.
          </p>
        ) : valueValid ? (
          <p className="notice notice--warning" role="status">
            Dieses Highlight erhält keine gültige Preisregel und erzeugt keinen
            Beitrag. Es wird in der Ereignisliste entsprechend gekennzeichnet.
          </p>
        ) : null}

        {previewError ? (
          <p className="form-error" role="alert">
            {previewError}
          </p>
        ) : null}

        <p className="hint">
          Es können ausschließlich aktive Mitglieder als Werfer gewählt werden.
          Mitglieder, die erst nach dem Anlegen des Spieltags angelegt wurden,
          sind ebenfalls wählbar. Der Werfername wird historisch gespeichert.
        </p>

        {mode === "add" ? (
          <>
            <label className="field">
              <span>Anzahl</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={countInput}
                onChange={(event) => setCountInput(event.target.value)}
              />
            </label>
            <p className="hint">
              Bei mehr als 1 werden entsprechend viele eigenständige Ereignisse
              angelegt. Bei Doppel-Shortlegs entstehen mehrere eigenständige
              Ereignisse mit denselben Werfern.
            </p>
          </>
        ) : null}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

interface DeleteHighlightDialogProps {
  event: HighlightEvent;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function DeleteHighlightDialog({
  event,
  onClose,
  onConfirm
}: DeleteHighlightDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm();
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Highlight löschen"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            onClick={onClose}
            disabled={submitting}
          >
            Abbrechen
          </button>
          <button
            type="button"
            className="button button--danger"
            onClick={handleConfirm}
            disabled={submitting}
          >
            Highlight löschen
          </button>
        </>
      }
    >
      <p>
        Das Ereignis{" "}
        <strong>
          {CATEGORY_LABELS[event.category]} {event.numericValue}
        </strong>{" "}
        von {event.throwers.map((thrower) => thrower.displayNameSnapshot).join(" & ")}{" "}
        wird endgültig gelöscht. Beiträge und Summen werden sofort neu
        berechnet.
      </p>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

interface DoubleBillingDialogProps {
  preview: DoubleBillingChangePreview;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function DoubleBillingDialog({
  preview,
  onClose,
  onConfirm
}: DoubleBillingDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm();
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Doppel-Shortleg-Option ändern"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            onClick={onClose}
            disabled={submitting}
          >
            Abbrechen
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={handleConfirm}
            disabled={submitting}
          >
            Option übernehmen
          </button>
        </>
      }
    >
      <p>
        Die Änderung gilt für alle {preview.doubleShortlegCount}{" "}
        {preview.doubleShortlegCount === 1
          ? "Doppel-Shortleg"
          : "Doppel-Shortlegs"}{" "}
        dieses Spieltags und wird als Voreinstellung für danach angelegte
        Spieltage übernommen.
      </p>
      <dl className="summary-grid">
        <div>
          <dt>Neue Option</dt>
          <dd>{DOUBLE_MODE_LABELS[preview.mode]}</dd>
        </div>
        <div>
          <dt>Gesamtbetrag des Spieltags</dt>
          <dd>
            {formatEuro(preview.beforeTotalCents)} →{" "}
            {formatEuro(preview.afterTotalCents)}{" "}
            <span className="summary-delta">
              ({formatDelta(preview.totalDeltaCents)})
            </span>
          </dd>
        </div>
      </dl>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
