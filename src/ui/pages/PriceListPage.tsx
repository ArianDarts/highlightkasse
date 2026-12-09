import { useState, type FormEvent } from "react";
import {
  addPriceRule,
  applyPriceRuleActivation,
  applyPriceRuleUpdate,
  applyRuleDeletion,
  calculateHighlightStatistics,
  CATEGORIES,
  CATEGORY_LABELS,
  formatEuro,
  formatRange,
  parseEuroToCents,
  previewPriceRuleActivation,
  previewPriceRuleDeletion,
  previewPriceRuleUpdate,
  resolveHighlightPrice,
  setPriceRuleActive,
  updatePriceRule,
  validatePriceRuleInput,
  type Category,
  type HighlightEvent,
  type PriceChangePreview,
  type PriceRule,
  type PriceRuleInput,
  type PriceRulePatch,
  type RuleChangeResult,
  type RuleChangeStrategy,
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

type RuleChangeTarget =
  | { kind: "update"; ruleId: number; patch: PriceRulePatch }
  | { kind: "activation"; ruleId: number; active: boolean };

type PriceDialog =
  | { kind: "form"; ruleId?: number }
  | { kind: "confirm-change"; change: RuleChangeTarget }
  | { kind: "delete"; ruleId: number }
  | null;

function previewRuleChange(
  season: Season,
  change: RuleChangeTarget,
  strategy: RuleChangeStrategy
): PriceChangePreview {
  return change.kind === "update"
    ? previewPriceRuleUpdate(season, change.ruleId, change.patch, strategy)
    : previewPriceRuleActivation(
        season,
        change.ruleId,
        change.active,
        strategy
      );
}

function ruleChangeResult(
  season: Season,
  change: RuleChangeTarget,
  strategy: RuleChangeStrategy
): RuleChangeResult {
  return change.kind === "update"
    ? applyPriceRuleUpdate(
        season.priceRules,
        season.highlights,
        change.ruleId,
        change.patch,
        strategy
      )
    : applyPriceRuleActivation(
        season.priceRules,
        season.highlights,
        change.ruleId,
        change.active,
        strategy
      );
}

function applyRuleChange(
  season: Season,
  change: RuleChangeTarget,
  strategy: RuleChangeStrategy
): Season {
  const result = ruleChangeResult(season, change, strategy);
  return {
    ...season,
    priceRules: result.rules,
    highlights: result.highlights
  };
}

function formatDelta(cents: number): string {
  return `${cents > 0 ? "+" : ""}${formatEuro(cents)}`;
}

function formatOptionalEuro(cents: number | null): string {
  return cents === null ? "kein Preis" : formatEuro(cents);
}

function describePriceTransitions(
  season: Season,
  affectedHighlightIds: readonly number[],
  rules: readonly PriceRule[],
  highlights: readonly HighlightEvent[]
): string[] {
  const afterById = new Map(
    highlights.map((highlight) => [highlight.id, highlight])
  );
  const seen = new Set<string>();
  const transitions: string[] = [];

  for (const highlightId of affectedHighlightIds) {
    const before = season.highlights.find(
      (highlight) => highlight.id === highlightId
    );
    if (!before) {
      continue;
    }

    const after = afterById.get(highlightId) ?? null;
    const beforePrice =
      resolveHighlightPrice(before, season.priceRules)?.pricePerPayerCents ??
      null;
    const afterPrice = after
      ? resolveHighlightPrice(after, rules)?.pricePerPayerCents ?? null
      : null;

    const label = !after
      ? "Highlight wird gelöscht"
      : beforePrice === afterPrice
        ? `${formatOptionalEuro(beforePrice)} bleibt`
        : `${formatOptionalEuro(beforePrice)} → ${formatOptionalEuro(
            afterPrice
          )}`;

    if (!seen.has(label)) {
      seen.add(label);
      transitions.push(label);
    }
  }

  return transitions;
}

function describeRuleChange(
  rule: PriceRule,
  change: RuleChangeTarget
): string {
  if (change.kind === "activation") {
    return change.active
      ? "Die Regel wird aktiviert."
      : "Die Regel wird deaktiviert.";
  }

  const parts: string[] = [];
  if (
    change.patch.category !== undefined &&
    change.patch.category !== rule.category
  ) {
    parts.push(
      `Kategorie ${CATEGORY_LABELS[rule.category]} → ${
        CATEGORY_LABELS[change.patch.category]
      }`
    );
  }

  const nextMin = change.patch.rangeMin ?? rule.rangeMin;
  const nextMax = change.patch.rangeMax ?? rule.rangeMax;
  if (nextMin !== rule.rangeMin || nextMax !== rule.rangeMax) {
    parts.push(`Bereich ${formatRange(rule)} → ${nextMin}–${nextMax}`);
  }

  if (
    change.patch.pricePerPayerCents !== undefined &&
    change.patch.pricePerPayerCents !== rule.pricePerPayerCents
  ) {
    parts.push(
      `Preis ${formatEuro(rule.pricePerPayerCents)} → ${formatEuro(
        change.patch.pricePerPayerCents
      )}`
    );
  }

  if (
    change.patch.active !== undefined &&
    change.patch.active !== rule.active
  ) {
    parts.push(change.patch.active ? "Regel wird aktiviert" : "Regel wird deaktiviert");
  }

  return parts.length > 0 ? parts.join(" · ") : "Die Regel wird geändert.";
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

    const contentChanged =
      input.category !== rule.category ||
      input.rangeMin !== rule.rangeMin ||
      input.rangeMax !== rule.rangeMax ||
      input.pricePerPayerCents !== rule.pricePerPayerCents;
    const activeChanged = patch.active !== rule.active;

    if (!contentChanged && !activeChanged) {
      await applyUpdate((current) => updatePriceRule(current, ruleId, patch));
      setDialog(null);
      return;
    }

    const change: RuleChangeTarget =
      !contentChanged && activeChanged
        ? { kind: "activation", ruleId, active: patch.active ?? true }
        : { kind: "update", ruleId, patch };

    const preview = previewRuleChange(season, change, "recalculate");
    if (preview.affectedHighlightIds.length === 0) {
      await applyUpdate((current) => applyRuleChange(current, change, "recalculate"));
      setDialog(null);
      return;
    }

    setDialog({ kind: "confirm-change", change });
  };

  const handleConfirmChange = async (
    change: RuleChangeTarget,
    strategy: RuleChangeStrategy
  ) => {
    await applyUpdate((current) => applyRuleChange(current, change, strategy));
    setDialog(null);
  };

  const handleToggleActive = async (rule: PriceRule) => {
    setActionError(null);
    const change: RuleChangeTarget = {
      kind: "activation",
      ruleId: rule.id,
      active: !rule.active
    };

    try {
      const preview = previewRuleChange(season, change, "recalculate");
      if (preview.affectedHighlightIds.length === 0) {
        await applyUpdate((current) =>
          setPriceRuleActive(current, rule.id, !rule.active)
        );
        return;
      }
      setDialog({ kind: "confirm-change", change });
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
            Änderungen an Preis, Bereich oder Status können vorhandene
            Highlights betreffen.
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
        Ohne tatsächlich betroffene Highlights wird eine Änderung direkt
        gespeichert. Sind Highlights betroffen, wählen Sie zwischen einer
        Neuberechnung und dem vorübergehenden Beibehalten der bisherigen Preise.
        Eine spätere vollständige Neuberechnung kann beibehaltene Preise
        weiterhin aktualisieren.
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
                  <td>
                    <span className="table-primary">{formatRange(rule)}</span>
                  </td>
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

      {dialog?.kind === "confirm-change" ? (
        <ConfirmRuleChangeDialog
          season={season}
          change={dialog.change}
          onClose={() => setDialog(null)}
          onConfirm={(strategy) =>
            handleConfirmChange(dialog.change, strategy)
          }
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

interface ConfirmRuleChangeDialogProps {
  season: Season;
  change: RuleChangeTarget;
  onClose: () => void;
  onConfirm: (strategy: RuleChangeStrategy) => Promise<void>;
}

function ConfirmRuleChangeDialog({
  season,
  change,
  onClose,
  onConfirm
}: ConfirmRuleChangeDialogProps) {
  const [strategy, setStrategy] = useState<RuleChangeStrategy>("recalculate");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const rule = season.priceRules.find(
    (candidate) => candidate.id === change.ruleId
  );
  const preview = previewRuleChange(season, change, strategy);
  const result = ruleChangeResult(season, change, strategy);
  const transitions = describePriceTransitions(
    season,
    preview.affectedHighlightIds,
    result.rules,
    result.highlights
  );
  const affectedCount = preview.affectedHighlightIds.length;
  const title =
    change.kind === "activation"
      ? change.active
        ? "Auswirkung der Aktivierung"
        : "Auswirkung der Deaktivierung"
      : "Auswirkung der Preisänderung";

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(strategy);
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
        <strong>
          {affectedCount === 1
            ? "1 vorhandenes Highlight ist von der Änderung betroffen."
            : `${affectedCount} vorhandene Highlights sind von der Änderung betroffen.`}
        </strong>{" "}
        Bitte entscheiden Sie, ob deren Preise neu berechnet oder vorübergehend
        beibehalten werden.
      </p>

      <div className="radio-list">
        <label
          className={
            strategy === "recalculate"
              ? "radio-card radio-card--selected"
              : "radio-card"
          }
        >
          <input
            type="radio"
            name="change-strategy"
            value="recalculate"
            checked={strategy === "recalculate"}
            onChange={() => setStrategy("recalculate")}
          />
          <span>
            <strong>Alle Highlights aktualisieren</strong>
            <span className="radio-card__hint">
              Alle Highlights werden gegen den neuen Regelbestand neu
              berechnet, auch auf vergangenen Spieltagen.
            </span>
          </span>
        </label>

        <label
          className={
            strategy === "retain"
              ? "radio-card radio-card--selected"
              : "radio-card"
          }
        >
          <input
            type="radio"
            name="change-strategy"
            value="retain"
            checked={strategy === "retain"}
            onChange={() => setStrategy("retain")}
          />
          <span>
            <strong>Bisherige Preise beibehalten</strong>
            <span className="radio-card__hint">
              Die betroffenen Highlights behalten ihren bisherigen Preis als
              vorübergehende Momentaufnahme. Eine spätere vollständige
              Neuberechnung kann diese Preise weiterhin aktualisieren.
            </span>
          </span>
        </label>
      </div>

      <dl className="summary-grid">
        {rule ? (
          <div>
            <dt>Änderung</dt>
            <dd>{describeRuleChange(rule, change)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Betroffene Highlights</dt>
          <dd>{affectedCount}</dd>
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
          <dt>Bisherige → neue Preise</dt>
          <dd>
            {transitions.length === 0 ? "keine" : transitions.join(" · ")}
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

  const previews: Record<RuleDeletionStrategy, PriceChangePreview> = {
    "delete-highlights": previewPriceRuleDeletion(
      season,
      rule.id,
      "delete-highlights"
    ),
    "keep-highlights": previewPriceRuleDeletion(
      season,
      rule.id,
      "keep-highlights"
    ),
    "keep-prices": previewPriceRuleDeletion(season, rule.id, "keep-prices")
  };
  const preview = previews[strategy];
  const result = applyRuleDeletion(
    season.priceRules,
    season.highlights,
    rule.id,
    strategy
  );
  const transitions = describePriceTransitions(
    season,
    preview.affectedHighlightIds,
    result.rules,
    result.highlights
  );
  const affectedCount = preview.affectedHighlightIds.length;

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(strategy);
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
          Diese Regel ist keinen vorhandenen Highlights zugeordnet. Die
          folgenden Varianten haben daher keine Auswirkung auf bestehende
          Highlights.
        </p>
      ) : (
        <p>
          <strong>
            {affectedCount === 1
              ? "1 vorhandenes Highlight fällt in den Wertebereich dieser Regel."
              : `${affectedCount} vorhandene Highlights fallen in den Wertebereich dieser Regel.`}
          </strong>{" "}
          Bitte entscheiden Sie, was mit diesen Highlights geschehen soll.
        </p>
      )}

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
            <strong>Highlights löschen</strong>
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
            <strong>Highlights neu bewerten</strong>
            <span className="radio-card__hint">
              Die Highlights bleiben erhalten und werden gegen die
              verbleibenden Regeln neu bewertet. Ohne passende Regel entfällt
              ihr Preis.
            </span>
          </span>
        </label>

        <label
          className={
            strategy === "keep-prices"
              ? "radio-card radio-card--selected"
              : "radio-card"
          }
        >
          <input
            type="radio"
            name="delete-strategy"
            value="keep-prices"
            checked={strategy === "keep-prices"}
            onChange={() => setStrategy("keep-prices")}
          />
          <span>
            <strong>Bisherige Preise beibehalten</strong>
            <span className="radio-card__hint">
              Die betroffenen Highlights behalten ihren bisherigen Preis als
              vorübergehende Momentaufnahme. Eine spätere vollständige
              Neuberechnung kann diese Preise weiterhin aktualisieren.
            </span>
          </span>
        </label>
      </div>

      <dl className="summary-grid">
        <div>
          <dt>Betroffene Highlights</dt>
          <dd>{affectedCount}</dd>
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
          <dt>Bisherige → neue Preise</dt>
          <dd>
            {transitions.length === 0 ? "keine" : transitions.join(" · ")}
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
