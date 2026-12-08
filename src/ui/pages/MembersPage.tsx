import { useState, type FormEvent } from "react";
import {
  addMember,
  archiveMember,
  calculateHighlightStatistics,
  calculateSeasonBilling,
  formatEuro,
  previewMemberArchive,
  previewMemberDeletion,
  reactivateMember,
  updateMember,
  type ArchiveOption,
  type Member,
  type MemberDeletionPreview,
  type MemberDeletionStrategy,
  type Season
} from "../../domain";
import { Modal } from "../components/Modal";
import { describeError, formatDate } from "../lib/format";

export interface MembersPageProps {
  season: Season;
  applyUpdate: (mutator: (season: Season) => Season) => Promise<Season>;
  deleteMember: (
    memberId: number,
    strategy: MemberDeletionStrategy
  ) => Promise<Season>;
}

type MemberDialog =
  | { kind: "add" }
  | { kind: "edit"; memberId: number }
  | { kind: "archive"; memberId: number }
  | { kind: "reactivate"; memberId: number }
  | { kind: "delete"; memberId: number }
  | { kind: "details"; memberId: number }
  | null;

interface MemberValues {
  displayName: string;
  notes: string | null;
}

function formatDelta(cents: number): string {
  return `${cents > 0 ? "+" : ""}${formatEuro(cents)}`;
}

function sortMembers(members: readonly Member[]): Member[] {
  return [...members].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "active" ? -1 : 1;
    }
    return a.displayName.localeCompare(b.displayName, "de");
  });
}

export function MembersPage({
  season,
  applyUpdate,
  deleteMember
}: MembersPageProps) {
  const [dialog, setDialog] = useState<MemberDialog>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const billing = calculateSeasonBilling(season);
  const statistics = calculateHighlightStatistics(season);
  const members = sortMembers(season.members);

  const amountFor = (memberId: number) =>
    billing.memberTotals.find((entry) => entry.memberId === memberId)?.cents ?? 0;
  const highlightCountFor = (memberId: number) =>
    statistics.byThrower.find((entry) => entry.memberId === memberId)?.count ?? 0;

  const incompleteMemberIds = new Set(billing.incompleteMemberIds);
  const isIncompleteFor = (memberId: number) =>
    incompleteMemberIds.has(memberId);

  const selectedMember = (memberId: number) =>
    season.members.find((member) => member.id === memberId) ?? null;

  const handleAdd = async (values: MemberValues) => {
    await applyUpdate((current) => addMember(current, values));
    setDialog(null);
  };

  const handleEdit = async (memberId: number, values: MemberValues) => {
    await applyUpdate((current) => updateMember(current, memberId, values));
    setDialog(null);
  };

  const handleArchive = async (memberId: number, option: ArchiveOption) => {
    await applyUpdate((current) => archiveMember(current, memberId, option));
    setDialog(null);
  };

  const handleReactivate = async (memberId: number) => {
    setActionError(null);
    try {
      await applyUpdate((current) => reactivateMember(current, memberId));
      setDialog(null);
    } catch (error) {
      setActionError(describeError(error));
      throw error;
    }
  };

  const handleDelete = async (
    memberId: number,
    strategy: MemberDeletionStrategy
  ) => {
    await deleteMember(memberId, strategy);
    setDialog(null);
  };

  return (
    <section className="page" aria-labelledby="page-title">
      <header className="page__header page__header--row">
        <div>
          <p className="eyebrow">Mannschaft</p>
          <h1 id="page-title">Mitglieder</h1>
          <p className="muted">
            Mitglieder verwalten, archivieren und reaktivieren. Archivierte
            Mitglieder bleiben in der Historie erhalten.
          </p>
        </div>
        <button
          type="button"
          className="button button--primary"
          onClick={() => setDialog({ kind: "add" })}
        >
          Mitglied hinzufügen
        </button>
      </header>

      {actionError ? (
        <p className="notice notice--error" role="alert">
          {actionError}
        </p>
      ) : null}

      {members.length === 0 ? (
        <div className="empty-panel">
          <span className="empty-panel__mark" aria-hidden="true">
            ◉
          </span>
          <h2>Noch keine Mitglieder</h2>
          <p className="muted">
            Legen Sie das erste Mitglied an. Neue Mitglieder werden nicht
            automatisch in bereits angelegte Spieltage übernommen.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Zustand</th>
                <th scope="col" className="numeric">
                  Soll gesamt
                </th>
                <th scope="col" className="numeric">
                  Eigene Highlights
                </th>
                <th scope="col">Archiv / Reaktivierung</th>
                <th scope="col">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id}>
                  <td>
                    <span className="table-primary">{member.displayName}</span>
                    {member.notes ? (
                      <span className="table-subtext">{member.notes}</span>
                    ) : null}
                  </td>
                  <td>
                    <span
                      className={
                        member.status === "active"
                          ? "badge badge--active"
                          : "badge badge--muted"
                      }
                    >
                      {member.status === "active" ? "aktiv" : "ehemalig"}
                    </span>
                  </td>
                  <td className="numeric">
                    {formatEuro(amountFor(member.id))}
                    {isIncompleteFor(member.id) ? (
                      <span
                        className="badge badge--warning"
                        title="Mindestens ein Highlight dieses Mitglieds hat keine gültige Preisregel."
                      >
                        unvollständig
                      </span>
                    ) : null}
                  </td>
                  <td className="numeric">{highlightCountFor(member.id)}</td>
                  <td>
                    <span className="table-subtext">
                      {member.status === "archived"
                        ? `Option ${member.archiveOption ?? "–"} · archiviert am ${formatDate(
                            member.archivedAt
                          )}`
                        : "—"}
                    </span>
                    {member.reactivatedAt ? (
                      <span className="table-subtext">
                        Reaktiviert am {formatDate(member.reactivatedAt)}
                      </span>
                    ) : null}
                  </td>
                  <td>
                    <div className="table-actions">
                      {member.status === "active" ? (
                        <>
                          <button
                            type="button"
                            className="button button--ghost button--small"
                            aria-label={`${member.displayName} bearbeiten`}
                            onClick={() =>
                              setDialog({ kind: "edit", memberId: member.id })
                            }
                          >
                            Bearbeiten
                          </button>
                          <button
                            type="button"
                            className="button button--ghost button--small"
                            aria-label={`${member.displayName} archivieren`}
                            onClick={() =>
                              setDialog({ kind: "archive", memberId: member.id })
                            }
                          >
                            Archivieren
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          aria-label={`${member.displayName} reaktivieren`}
                          onClick={() =>
                            setDialog({ kind: "reactivate", memberId: member.id })
                          }
                        >
                          Reaktivieren
                        </button>
                      )}
                      <button
                        type="button"
                        className="button button--ghost button--small"
                        aria-label={`${member.displayName} löschen`}
                        onClick={() =>
                          setDialog({ kind: "delete", memberId: member.id })
                        }
                      >
                        Löschen
                      </button>
                      <button
                        type="button"
                        className="button button--ghost button--small"
                        aria-label={`${member.displayName} Details`}
                        onClick={() =>
                          setDialog({ kind: "details", memberId: member.id })
                        }
                      >
                        Details
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === "add" ? (
        <MemberFormDialog
          title="Mitglied hinzufügen"
          submitLabel="Mitglied hinzufügen"
          onClose={() => setDialog(null)}
          onSubmit={handleAdd}
        />
      ) : null}

      {dialog?.kind === "edit" ? (
        <MemberFormDialog
          title="Mitglied bearbeiten"
          submitLabel="Änderungen speichern"
          member={selectedMember(dialog.memberId)}
          onClose={() => setDialog(null)}
          onSubmit={(values) => handleEdit(dialog.memberId, values)}
        />
      ) : null}

      {dialog?.kind === "archive"
        ? (() => {
            const member = selectedMember(dialog.memberId);
            return member ? (
              <ArchiveMemberDialog
                season={season}
                member={member}
                onClose={() => setDialog(null)}
                onSubmit={(option) => handleArchive(member.id, option)}
              />
            ) : null;
          })()
        : null}

      {dialog?.kind === "reactivate"
        ? (() => {
            const member = selectedMember(dialog.memberId);
            return member ? (
              <ReactivateMemberDialog
                member={member}
                onClose={() => setDialog(null)}
                onSubmit={() => handleReactivate(member.id)}
              />
            ) : null;
          })()
        : null}

      {dialog?.kind === "delete"
        ? (() => {
            const member = selectedMember(dialog.memberId);
            return member ? (
              <DeleteMemberDialog
                season={season}
                member={member}
                onClose={() => setDialog(null)}
                onSubmit={(strategy) => handleDelete(member.id, strategy)}
              />
            ) : null;
          })()
        : null}

      {dialog?.kind === "details"
        ? (() => {
            const member = selectedMember(dialog.memberId);
            return member ? (
              <MemberDetailsDialog
                member={member}
                amountCents={amountFor(member.id)}
                highlightCount={highlightCountFor(member.id)}
                incomplete={isIncompleteFor(member.id)}
                onClose={() => setDialog(null)}
              />
            ) : null;
          })()
        : null}
    </section>
  );
}

interface MemberFormDialogProps {
  title: string;
  submitLabel: string;
  member?: Member | null;
  onClose: () => void;
  onSubmit: (values: MemberValues) => Promise<void>;
}

function MemberFormDialog({
  title,
  submitLabel,
  member,
  onClose,
  onSubmit
}: MemberFormDialogProps) {
  const [displayName, setDisplayName] = useState(member?.displayName ?? "");
  const [notes, setNotes] = useState(member?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        displayName,
        notes: notes.trim().length === 0 ? null : notes
      });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={title}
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
            form="member-form"
            className="button button--primary"
            disabled={submitting}
          >
            {submitLabel}
          </button>
        </>
      }
    >
      <form id="member-form" className="form" onSubmit={handleSubmit}>
        <label className="field">
          <span>
            Name <span aria-hidden="true">*</span>
          </span>
          <input
            autoFocus
            required
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="z. B. Hannes"
          />
        </label>
        <label className="field">
          <span>Notiz (optional)</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Optionale Angaben zum Mitglied"
          />
        </label>
        {member ? (
          <p className="hint">
            Namensänderungen wirken nicht rückwirkend auf bereits angelegte
            Spieltage. Dort bleibt der damalige Name sichtbar.
          </p>
        ) : (
          <p className="hint">
            Neue Mitglieder werden nicht automatisch in bereits angelegte
            Spieltage übernommen, dürfen dort aber als Werfer ausgewählt werden.
          </p>
        )}
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

interface ArchiveMemberDialogProps {
  season: Season;
  member: Member;
  onClose: () => void;
  onSubmit: (option: ArchiveOption) => Promise<void>;
}

function ArchiveMemberDialog({
  season,
  member,
  onClose,
  onSubmit
}: ArchiveMemberDialogProps) {
  const [option, setOption] = useState<ArchiveOption | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const preview = option
    ? previewMemberArchive(season, member.id, option)
    : null;
  const affectedGameDays = preview
    ? preview.affectedGameDayIds.map((gameDayId) => {
        const gameDay = season.gameDays.find(
          (candidate) => candidate.id === gameDayId
        );
        return gameDay ? gameDay.name : `Spieltag ${gameDayId}`;
      })
    : [];

  const handleSubmit = async () => {
    if (!option) {
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(option);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Mitglied archivieren: ${member.displayName}`}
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
            onClick={handleSubmit}
            disabled={!option || submitting}
          >
            Archivieren
          </button>
        </>
      }
    >
      <p>
        Wählen Sie genau eine Austrittsoption. Historische Highlights und
        Spieltag-Snapshots werden nicht gelöscht.
      </p>

      <div className="radio-list">
        <label
          className={
            option === "A" ? "radio-card radio-card--selected" : "radio-card"
          }
        >
          <input
            type="radio"
            name="archive-option"
            value="A"
            checked={option === "A"}
            onChange={() => setOption("A")}
          />
          <span>
            <strong>Option A – Beitrag für alles</strong>
            <span className="radio-card__hint">
              Das Mitglied bleibt für sämtliche bereits angelegten und alle
              künftig angelegten Spieltage beitragspflichtig.
            </span>
          </span>
        </label>

        <label
          className={
            option === "B" ? "radio-card radio-card--selected" : "radio-card"
          }
        >
          <input
            type="radio"
            name="archive-option"
            value="B"
            checked={option === "B"}
            onChange={() => setOption("B")}
          />
          <span>
            <strong>Option B – Nur gespielte Spieltage</strong>
            <span className="radio-card__hint">
              Das Mitglied bleibt für die bis zum Ausscheiden angelegten
              Spieltage beitragspflichtig. Künftige Spieltage berücksichtigen es
              nicht mehr. Es wird keine Anwesenheit oder einzelne Spiele
              erfasst.
            </span>
          </span>
        </label>
      </div>

      {preview ? (
        <div className="summary">
          <h3>Auswirkung der Archivierung</h3>
          <p className="muted">
            {affectedGameDays.length === 0
              ? "Keine bestehenden Spieltage ändern ihre Beitragspflicht."
              : `Betroffene Spieltage: ${affectedGameDays.join(", ")}`}
          </p>
          <dl className="summary-grid">
            <div>
              <dt>Soll des Mitglieds</dt>
              <dd>
                {formatEuro(preview.memberBeforeCents)} →{" "}
                {formatEuro(preview.memberAfterCents)}{" "}
                <span className="summary-delta">
                  ({formatDelta(preview.memberDeltaCents)})
                </span>
              </dd>
            </div>
            <div>
              <dt>Kasse gesamt</dt>
              <dd>
                {formatEuro(preview.beforeTotalCents)} →{" "}
                {formatEuro(preview.afterTotalCents)}{" "}
                <span className="summary-delta">
                  ({formatDelta(preview.totalDeltaCents)})
                </span>
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="muted">
          Bitte wählen Sie eine Option, um die Auswirkungen zu sehen.
        </p>
      )}

      <p className="hint">
        Nach dem Archivieren erscheint das Mitglied nicht mehr im
        Mitglieder-Raster und nicht mehr in der Werferauswahl.
      </p>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

interface DeleteMemberDialogProps {
  season: Season;
  member: Member;
  onClose: () => void;
  onSubmit: (strategy: MemberDeletionStrategy) => Promise<void>;
}

function DeleteMemberDialog({
  season,
  member,
  onClose,
  onSubmit
}: DeleteMemberDialogProps) {
  const [strategy, setStrategy] = useState<MemberDeletionStrategy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const preview: MemberDeletionPreview | null = strategy
    ? previewMemberDeletion(season, member.id, strategy)
    : null;
  const affectedHighlightCount = preview?.affectedHighlightIds.length ?? 0;
  const affectedDoubleShortlegCount = preview
    ? season.highlights.filter(
        (highlight) =>
          highlight.eventType === "double" &&
          preview.affectedHighlightIds.includes(highlight.id)
      ).length
    : 0;
  const affectedGameDays = preview
    ? preview.affectedGameDayIds.map((gameDayId) => {
        const gameDay = season.gameDays.find(
          (candidate) => candidate.id === gameDayId
        );
        return gameDay ? gameDay.name : `Spieltag ${gameDayId}`;
      })
    : [];
  const remainingMemberCount = season.members.length - 1;

  const handleSubmit = async () => {
    if (!strategy) {
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(strategy);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Mitglied löschen: ${member.displayName}`}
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
            onClick={handleSubmit}
            disabled={!strategy || submitting}
          >
            Mitglied löschen
          </button>
        </>
      }
    >
      <p>
        Die Löschung ist endgültig. Wählen Sie genau eine Variante und prüfen
        Sie anschließend die Auswirkungen, bevor Sie die Löschung bestätigen.
      </p>

      <div className="radio-list">
        <label
          className={
            strategy === "delete-highlights"
              ? "radio-card radio-card--selected"
              : "radio-card"
          }
        >
          <input
            type="radio"
            name="member-delete-strategy"
            value="delete-highlights"
            checked={strategy === "delete-highlights"}
            onChange={() => setStrategy("delete-highlights")}
          />
          <span>
            <strong>Mitglied und alle Highlights löschen</strong>
            <span className="radio-card__hint">
              Das Mitglied sowie alle Highlights, an denen es als Werfer
              beteiligt ist, werden endgültig gelöscht. Betroffene
              Doppel-Shortlegs werden als ganzes Ereignis entfernt.
            </span>
          </span>
        </label>

        <label
          className={
            strategy === "keep-highlights"
              ? "radio-card radio-card--selected"
              : "radio-card"
          }
        >
          <input
            type="radio"
            name="member-delete-strategy"
            value="keep-highlights"
            checked={strategy === "keep-highlights"}
            onChange={() => setStrategy("keep-highlights")}
          />
          <span>
            <strong>Mitglied löschen, Highlights behalten</strong>
            <span className="radio-card__hint">
              Das Mitglied wird gelöscht. Seine Highlights bleiben mit dem
              historischen Werfernamen erhalten, damit vergangene Spieltage
              nachvollziehbar bleiben.
            </span>
          </span>
        </label>
      </div>

      {preview ? (
        <div className="summary">
          <h3>Auswirkung der Löschung</h3>
          <dl className="summary-grid">
            <div>
              <dt>Betroffene Highlights</dt>
              <dd>{affectedHighlightCount}</dd>
            </div>
            <div>
              <dt>Betroffene Spieltage</dt>
              <dd>
                {affectedGameDays.length === 0
                  ? "keine"
                  : affectedGameDays.join(", ")}
              </dd>
            </div>
            <div>
              <dt>Betroffene Doppel-Shortlegs</dt>
              <dd>{affectedDoubleShortlegCount}</dd>
            </div>
            <div>
              <dt>Kasse gesamt</dt>
              <dd>
                {formatEuro(preview.beforeTotalCents)} →{" "}
                {formatEuro(preview.afterTotalCents)}{" "}
                <span className="summary-delta">
                  ({formatDelta(preview.totalDeltaCents)})
                </span>
              </dd>
            </div>
            <div>
              <dt>Soll des Mitglieds</dt>
              <dd>
                {formatEuro(preview.memberBeforeCents)} →{" "}
                {formatEuro(preview.memberAfterCents)}{" "}
                <span className="summary-delta">
                  ({formatDelta(preview.memberDeltaCents)})
                </span>
              </dd>
            </div>
            <div>
              <dt>Verbleibende Mitglieder</dt>
              <dd>{remainingMemberCount}</dd>
            </div>
          </dl>

          {strategy === "delete-highlights" ? (
            <p className="muted">
              {affectedHighlightCount === 0
                ? "Es werden keine Highlights gelöscht."
                : affectedHighlightCount === 1
                  ? "1 Highlight wird endgültig gelöscht."
                  : `${affectedHighlightCount} Highlights werden endgültig gelöscht.`}
            </p>
          ) : (
            <p className="muted">
              {affectedHighlightCount === 0
                ? "Es bleiben keine Highlights des Mitglieds zurück."
                : affectedHighlightCount === 1
                  ? `1 Highlight bleibt mit dem historischen Werfernamen „${member.displayName}“ erhalten.`
                  : `${affectedHighlightCount} Highlights bleiben mit dem historischen Werfernamen „${member.displayName}“ erhalten.`}
              {preview.detachedThrowerCount > 0
                ? preview.detachedThrowerCount === 1
                  ? " 1 Werferzuordnung wird vom Mitglied gelöst."
                  : ` ${preview.detachedThrowerCount} Werferzuordnungen werden vom Mitglied gelöst.`
                : ""}
            </p>
          )}
        </div>
      ) : (
        <p className="muted">
          Bitte wählen Sie eine Variante, um die Auswirkungen zu sehen.
        </p>
      )}

      {preview?.afterIncomplete ? (
        <p className="notice notice--warning" role="status">
          Nach der Löschung können einzelne verbleibende Highlights keiner
          gültigen Preisregel mehr zugeordnet werden. Betroffene Summen werden
          als unvollständig gekennzeichnet.
        </p>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

interface ReactivateMemberDialogProps {
  member: Member;
  onClose: () => void;
  onSubmit: () => Promise<void>;
}

function ReactivateMemberDialog({
  member,
  onClose,
  onSubmit
}: ReactivateMemberDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit();
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Mitglied reaktivieren: ${member.displayName}`}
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
            onClick={handleSubmit}
            disabled={submitting}
          >
            Reaktivieren
          </button>
        </>
      }
    >
      <p>
        Das Mitglied erscheint wieder in der aktiven Mitgliederverwaltung und
        wird nur auf neu angelegten Spieltagen automatisch berücksichtigt.
      </p>
      <p className="muted">
        Bereits angelegte Spieltage bleiben hinsichtlich ihrer Mitglieder und
        Beitragspflicht unverändert. Die frühere Austrittsoption bleibt als
        historische Angabe sichtbar.
      </p>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

interface MemberDetailsDialogProps {
  member: Member;
  amountCents: number;
  highlightCount: number;
  incomplete: boolean;
  onClose: () => void;
}

function MemberDetailsDialog({
  member,
  amountCents,
  highlightCount,
  incomplete,
  onClose
}: MemberDetailsDialogProps) {
  return (
    <Modal
      title={`Details: ${member.displayName}`}
      onClose={onClose}
      footer={
        <button type="button" className="button button--primary" onClick={onClose}>
          Schließen
        </button>
      }
    >
      <dl className="summary-grid">
        <div>
          <dt>Zustand</dt>
          <dd>{member.status === "active" ? "aktiv" : "ehemalig"}</dd>
        </div>
        <div>
          <dt>Soll gesamt</dt>
          <dd>
            {formatEuro(amountCents)}
            {incomplete ? " (unvollständig)" : ""}
          </dd>
        </div>
        <div>
          <dt>Eigene Highlights</dt>
          <dd>{highlightCount}</dd>
        </div>
        <div>
          <dt>Angelegt am</dt>
          <dd>{formatDate(member.createdAt)}</dd>
        </div>
        {member.archiveOption ? (
          <div>
            <dt>Letzte Austrittsoption</dt>
            <dd>Option {member.archiveOption}</dd>
          </div>
        ) : null}
        {member.archivedAt ? (
          <div>
            <dt>Archiviert am</dt>
            <dd>{formatDate(member.archivedAt)}</dd>
          </div>
        ) : null}
        {member.reactivatedAt ? (
          <div>
            <dt>Reaktiviert am</dt>
            <dd>{formatDate(member.reactivatedAt)}</dd>
          </div>
        ) : null}
      </dl>
      {member.notes ? <p className="muted">{member.notes}</p> : null}
    </Modal>
  );
}
