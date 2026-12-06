import { useState, type FormEvent } from "react";
import {
  addPriceRule,
  calculateHighlightStatistics,
  CATEGORIES,
  CATEGORY_LABELS,
  formatEuro,
  formatRange,
  parseEuroToCents,
  previewPriceRuleDeletion,
  previewPriceRuleUpdate,
  setPriceRuleActive,
  updatePriceRule,
  validatePriceRuleInput,
  type Category,
  type PriceChangePreview,
  type PriceRule,
  type PriceRuleInput,
  type PriceRulePatch,
  type RuleDeletionStrategy,
  type Season
} from "../../domain";
import { Modal } from "../components/Modal";
import { describeError } from "../lib/format";

export interface PriceListPageProps {
  season: Season;
  applyUpdate: (mutator: (season: Season) => Season) => Promise<Season>;
  deletePriceRule: (
    ruleId: number,
    strategy: RuleDeletionStrategy
  ) => Promise<Season>;
}

type PriceDialog =
  | { kind: "form"; ruleId?: number }
  | {
      kind: "confirm-edit";
      ruleId: number;
      patch: PriceRulePatch;
      preview: PriceChangePreview;
    }
  | { kind: "delete"; ruleId: number }
  | null;

function formatDelta(cents: number): string {
  return `${cents > 0 ? "+" : ""}${formatEuro(cents)}`;
}

function gameDayNames(season: Season, gameDayIds: readonly number[]): string {
  return gameDayIds
    .map((gameDayId) => {
      const gameDay = season.gameDays.find(
        (candidate) => candidate.id === gameDayId
      );
      return gameDay ? gameDay.name : `Spieltag ${gameDayId}`;
    })
    .join(", ");
}

export function PriceListPage({
  season,
  applyUpdate,
  deletePriceRule
}: PriceListPageProps) {
  const [category, setCategory] = useState<Category>("highscore");
  const [dialog, setDialog] = useState<PriceDialog>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const rules = season.priceRules
    .filter((rule) => rule.category === category)
    .sort(
      (a, b) =>
        a.rangeMin - b.rangeMin ||
        a.rangeMax - b.rangeMax ||
        a.id - b.id
    );

  const statistics = calculateHighlightStatistics(season);
  const unassignedCount = statistics.unassignedCount;

  const selectedRule = (ruleId: number) =>
    season.priceRules.find((rule) => rule.id === ruleId) ?? null;

  const handleFormSubmit = async (
    ruleId: number | undefined,
    input: PriceRuleInput
  ) => {
    if (ruleId === undefined) {
      await applyUpdate((current) => addPriceRule(current, input));
      setDialog(null);
      return;
    }

    const rule = selectedRule(ruleId);
    if (!rule) {
      throw new Error("Die Preisregel wurde nicht gefunden.");
    }

    const patch: PriceRulePatch = {
      category: input.category,
      rangeMin: input.rangeMin,
      rangeMax: input.rangeMax,
      pricePerPayerCents: input.pricePerPayerCents,
      active: input.active ?? true
    };

    const priceOrRangeChanged =
      input.category !== rule.category ||
      input.rangeMin !== rule.rangeMin ||
      input.rangeMax !== rule.rangeMax ||
      input.pricePerPayerCents !== rule.pricePerPayerCents;

    if (!priceOrRangeChanged) {
      await applyUpdate((current) => updatePriceRule(current, ruleId, patch));
      setDialog(null);
      return;
    }

    const preview = previewPriceRuleUpdate(season, ruleId, patch);
    if (preview.affectedHighlightIds.length === 0) {
      await applyUpdate((current) => updatePriceRule(current, ruleId, patch));
      setDialog(null);
      return;
    }

    setDialog({ kind: "confirm-edit", ruleId, patch, preview });
  };

  const handleConfirmEdit = async (
    ruleId: number,
    patch: PriceRulePatch
  ) => {
    await applyUpdate((current) => updatePriceRule(current, ruleId, patch));
    setDialog(null);
  };

  const handleToggleActive = async (rule: PriceRule) => {
    setActionError(null);
    try {
      await applyUpdate((current) =>
        setPriceRuleActive(current, rule.id, !rule.active)
      );
    } catch (error) {
      setActionError(describeError(error));
    }
  };

  const handleDelete = async (
    ruleId: number,
    strategy: RuleDeletionStrategy
  ) => {
    setActionError(null);
    try {
      await deletePriceRule(ruleId, strategy);
      setDialog(null);
    } catch (error) {
      setActionError(describeError(error));
      throw error;
    }
  };

  return (
    <section className="page" aria-labelledby="page-title">
      <header className="page__header page__header--row">
        <div>
          <p className="eyebrow">Abrechnung</p>
          <h1 id="page-title">Preisliste</h1>
          <p className="muted">
            Preisregeln für Highscore, Highfinish und Shortleg pflegen.
            Änderungen an Preis oder Wertebereich berechnen alle vorhandenen
            Highlights neu.
          </p>
        </div>
        <button
          type="button"
          className="button button--primary"
          onClick={() => setDialog({ kind: "form" })}
        >
          Regel hinzufügen
        </button>
      </header>

      {actionError ? (
        <p className="notice notice--error" role="alert">
          {actionError}
        </p>
      ) : null}

      {unassignedCount > 0 ? (
        <div className="notice notice--warning" role="status">
          <strong>
            {unassignedCount === 1
              ? "1 Highlight ist keiner gültigen Preisregel zugeordnet."
              : `${unassignedCount} Highlights sind keiner gültigen Preisregel zugeordnet.`}
          </strong>
          <span>
            Betroffene Summen sind unvollständig. Legen Sie eine passende aktive
            Regel an oder reaktivieren Sie eine Regel.
          </span>
        </div>
      ) : null}

      <p className="notice notice--info">
        Jede Preis- oder Bereichsänderung berechnet alle vorhandenen Highlights
        über alle Spieltage hinweg neu. Es gibt keine dauerhaft gespeicherten
        Highlight-Preise.
      </p>

      <div className="tabs" role="tablist" aria-label="Highlight-Kategorien">
        {CATEGORIES.map((candidate) => (
          <button
            key={candidate}
            type="button"
            role="tab"
            aria-selected={category === candidate}
            className={
              category === candidate ? "tab tab--active" : "tab"
            }
            onClick={() => setCategory(candidate)}
          >
            {CATEGORY_LABELS[candidate]}
          </button>
        ))}
      </div>

      {rules.length === 0 ? (
        <div className="empty-panel">
          <span className="empty-panel__mark" aria-hidden="true">
            €
          </span>
          <h2>Noch keine Preisregeln in dieser Kategorie</h2>
          <p className="muted">
            Legen Sie eine Regel mit Wertebereich und Preis pro
            beitragspflichtigem Mitglied an.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Bereich</th>
                <th scope="col" className="numeric">
                  Preis pro Kopf
                </th>
                <th scope="col">Status</th>
                <th scope="col">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <td className="table-primary">{formatRange(rule)}</td>
                  <td className="numeric">
                    {formatEuro(rule.pricePerPayerCents)}
                  </td>
                  <td>
                    <span
                      className={
                        rule.active
                          ? "badge badge--active"
                          : "badge badge--muted"
                      }
                    >
                      {rule.active ? "aktiv" : "inaktiv"}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="button button--ghost button--small"
                        aria-label={`Regel ${CATEGORY_LABELS[rule.category]} ${formatRange(
                          rule
                        )} bearbeiten`}
                        onClick={() =>
                          setDialog({ kind: "form", ruleId: rule.id })
                        }
                      >
                        Bearbeiten
                      </button>
                      <button
                        type="button"
                        className="button button--ghost button--small"
                        aria-label={`Regel ${CATEGORY_LABELS[rule.category]} ${formatRange(
                          rule
                        )} ${rule.active ? "deaktivieren" : "aktivieren"}`}
                        onClick={() => handleToggleActive(rule)}
                      >
                        {rule.active ? "Deaktivieren" : "Aktivieren"}
                      </button>
                      <button
                        type="button"
                        className="button button--ghost button--small"
                        aria-label={`Regel ${CATEGORY_LABELS[rule.category]} ${formatRange(
                          rule
                        )} löschen`}
                        onClick={() =>
                          setDialog({ kind: "delete", ruleId: rule.id })
                        }
                      >
                        Löschen
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === "form" ? (
        <PriceRuleFormDialog
          category={category}
          rule={
            dialog.ruleId !== undefined
              ? selectedRule(dialog.ruleId) ?? undefined
              : undefined
          }
          existingRules={season.priceRules}
          onClose={() => setDialog(null)}
          onSubmit={(input) => handleFormSubmit(dialog.ruleId, input)}
        />
      ) : null}

      {dialog?.kind === "confirm-edit" ? (
        <ConfirmPriceChangeDialog
          season={season}
          preview={dialog.preview}
          onClose={() => setDialog(null)}
          onConfirm={() => handleConfirmEdit(dialog.ruleId, dialog.patch)}
        />
      ) : null}

      {dialog?.kind === "delete"
        ? (() => {
            const rule = selectedRule(dialog.ruleId);
            return rule ? (
              <DeletePriceRuleDialog
                season={season}
                rule={rule}
                onClose={() => setDialog(null)}
                onConfirm={(strategy) => handleDelete(rule.id, strategy)}
              />
            ) : null;
          })()
        : null}
    </section>
  );
}

interface PriceRuleFormDialogProps {
  category: Category;
  rule?: PriceRule;
  existingRules: readonly PriceRule[];
  onClose: () => void;
  onSubmit: (input: PriceRuleInput) => Promise<void>;
}

function PriceRuleFormDialog({
  category,
  rule,
  existingRules,
  onClose,
  onSubmit
}: PriceRuleFormDialogProps) {
  const [rangeMinInput, setRangeMinInput] = useState(
    rule ? String(rule.rangeMin) : ""
  );
  const [rangeMaxInput, setRangeMaxInput] = useState(
    rule ? String(rule.rangeMax) : ""
  );
  const [priceInput, setPriceInput] = useState(
    rule ? formatEuro(rule.pricePerPayerCents).replace(" €", "") : ""
  );
  const [active, setActive] = useState(rule ? rule.active : true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const buildInput = (): { input?: PriceRuleInput; error?: string } => {
    if (
      rangeMinInput.trim().length === 0 ||
      rangeMaxInput.trim().length === 0
    ) {
      return { error: "Bitte Unter- und Obergrenze angeben." };
    }

    const rangeMin = Number(rangeMinInput);
    const rangeMax = Number(rangeMaxInput);
    if (!Number.isInteger(rangeMin) || !Number.isInteger(rangeMax)) {
      return { error: "Unter- und Obergrenze müssen ganzzahlig sein." };
    }

    let pricePerPayerCents: number;
    try {
      pricePerPayerCents = parseEuroToCents(priceInput);
    } catch (caught) {
      return { error: describeError(caught) };
    }

    const input: PriceRuleInput = {
      category,
      rangeMin,
      rangeMax,
      pricePerPayerCents,
      active
    };

    try {
      validatePriceRuleInput(input, existingRules, rule?.id);
    } catch (caught) {
      return { error: describeError(caught) };
    }

    return { input };
  };

  const hasAllInputs =
    rangeMinInput.trim().length > 0 &&
    rangeMaxInput.trim().length > 0 &&
    priceInput.trim().length > 0;
  const liveError = hasAllInputs ? buildInput().error ?? null : null;
  const shownError = error ?? liveError;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const result = buildInput();
    if (!result.input) {
      setError(result.error ?? "Die Eingaben sind ungültig.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(result.input);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        rule
          ? `Regel bearbeiten: ${CATEGORY_LABELS[category]}`
          : `Regel hinzufügen: ${CATEGORY_LABELS[category]}`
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
            form="price-rule-form"
            className="button button--primary"
            disabled={submitting}
          >
            {rule ? "Änderungen speichern" : "Regel hinzufügen"}
          </button>
        </>
      }
    >
      <form id="price-rule-form" className="form" onSubmit={handleSubmit}>
        <p className="muted">
          Kategorie: <strong>{CATEGORY_LABELS[category]}</strong>
        </p>
        <div className="form-row">
          <label className="field">
            <span>
              Bereich von <span aria-hidden="true">*</span>
            </span>
            <input
              autoFocus
              inputMode="numeric"
              value={rangeMinInput}
              onChange={(event) => setRangeMinInput(event.target.value)}
              placeholder="z. B. 171"
            />
          </label>
          <label className="field">
            <span>
              Bereich bis <span aria-hidden="true">*</span>
            </span>
            <input
              inputMode="numeric"
              value={rangeMaxInput}
              onChange={(event) => setRangeMaxInput(event.target.value)}
              placeholder="z. B. 180"
            />
          </label>
        </div>
        <label className="field">
          <span>
            Preis pro beitragspflichtigem Mitglied <span aria-hidden="true">*</span>
          </span>
          <input
            inputMode="decimal"
            value={priceInput}
            onChange={(event) => setPriceInput(event.target.value)}
            placeholder="z. B. 0,50"
          />
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          Regel aktiv
        </label>
        <p className="hint">
          Ganzzahlige Grenzen, 0 ist erlaubt. Preise in Euro mit Komma, z. B.
          „0,50“. Überschneidungen innerhalb derselben Kategorie werden auch
          gegen inaktive Regeln geprüft.
        </p>
        {shownError ? (
          <p className="form-error" role="alert">
            {shownError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

interface ConfirmPriceChangeDialogProps {
  season: Season;
  preview: PriceChangePreview;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function ConfirmPriceChangeDialog({
  season,
  preview,
  onClose,
  onConfirm
}: ConfirmPriceChangeDialogProps) {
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
      title="Auswirkung der Preisänderung"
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
            Änderung bestätigen
          </button>
        </>
      }
    >
      <p>
        Die Änderung berechnet alle vorhandenen Highlights neu, auch auf
        vergangenen Spieltagen.
      </p>
      <dl className="summary-grid">
        <div>
          <dt>Betroffene Highlights</dt>
          <dd>{preview.affectedHighlightIds.length}</dd>
        </div>
        <div>
          <dt>Betroffene Spieltage</dt>
          <dd>
            {preview.affectedGameDayIds.length === 0
              ? "keine"
              : gameDayNames(season, preview.affectedGameDayIds)}
          </dd>
        </div>
        <div>
          <dt>Kasse gesamt</dt>
          <dd>
            {formatEuro(preview.before.totalCents)} →{" "}
            {formatEuro(preview.after.totalCents)}{" "}
            <span className="summary-delta">
              ({formatDelta(preview.totalDeltaCents)})
            </span>
          </dd>
        </div>
      </dl>
      {preview.after.incomplete ? (
        <p className="notice notice--warning" role="status">
          Nach der Änderung können einzelne Highlights keiner gültigen
          Preisregel mehr zugeordnet werden. Betroffene Summen werden als
          unvollständig gekennzeichnet.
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

interface DeletePriceRuleDialogProps {
  season: Season;
  rule: PriceRule;
  onClose: () => void;
  onConfirm: (strategy: RuleDeletionStrategy) => Promise<void>;
}

function DeletePriceRuleDialog({
  season,
  rule,
  onClose,
  onConfirm
}: DeletePriceRuleDialogProps) {
  const [strategy, setStrategy] = useState<RuleDeletionStrategy>(
    "keep-highlights"
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const deletePreview = previewPriceRuleDeletion(
    season,
    rule.id,
    "delete-highlights"
  );
  const keepPreview = previewPriceRuleDeletion(
    season,
    rule.id,
    "keep-highlights"
  );
  const affectedCount = deletePreview.affectedHighlightIds.length;
  const preview =
    strategy === "delete-highlights" ? deletePreview : keepPreview;

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(affectedCount === 0 ? "keep-highlights" : strategy);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Preisregel löschen: ${CATEGORY_LABELS[rule.category]} ${formatRange(
        rule
      )}`}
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
            Regel löschen
          </button>
        </>
      }
    >
      {affectedCount === 0 ? (
        <p>
          Diese Regel ist keinen vorhandenen Highlights zugeordnet und kann
          ohne weitere Entscheidung gelöscht werden.
        </p>
      ) : (
        <>
          <p>
            <strong>
              {affectedCount === 1
                ? "1 vorhandenes Highlight fällt in den Wertebereich dieser Regel."
                : `${affectedCount} vorhandene Highlights fallen in den Wertebereich dieser Regel.`}
            </strong>{" "}
            Bitte entscheiden Sie, was mit diesen Highlights geschehen soll.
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
                name="delete-strategy"
                value="delete-highlights"
                checked={strategy === "delete-highlights"}
                onChange={() => setStrategy("delete-highlights")}
              />
              <span>
                <strong>Zugehörige Highlights ebenfalls löschen</strong>
                <span className="radio-card__hint">
                  Die betroffenen Highlights und ihre Werferzuordnungen werden
                  endgültig gelöscht.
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
                name="delete-strategy"
                value="keep-highlights"
                checked={strategy === "keep-highlights"}
                onChange={() => setStrategy("keep-highlights")}
              />
              <span>
                <strong>Zugehörige Highlights behalten</strong>
                <span className="radio-card__hint">
                  Die Highlights bleiben erhalten und werden neu ausgewertet.
                  Sie werden einer anderen aktiven Regel zugeordnet oder als
                  „keine gültige Preisregel“ markiert.
                </span>
              </span>
            </label>
          </div>
        </>
      )}

      <dl className="summary-grid">
        <div>
          <dt>Betroffene Spieltage</dt>
          <dd>
            {preview.affectedGameDayIds.length === 0
              ? "keine"
              : gameDayNames(season, preview.affectedGameDayIds)}
          </dd>
        </div>
        <div>
          <dt>Kasse gesamt</dt>
          <dd>
            {formatEuro(preview.before.totalCents)} →{" "}
            {formatEuro(preview.after.totalCents)}{" "}
            <span className="summary-delta">
              ({formatDelta(preview.totalDeltaCents)})
            </span>
          </dd>
        </div>
      </dl>

      {affectedCount > 0 && preview.after.incomplete ? (
        <p className="notice notice--warning" role="status">
          Nach dem Löschen bleiben Highlights ohne gültige Preisregel zurück.
          Betroffene Summen werden als unvollständig gekennzeichnet.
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
