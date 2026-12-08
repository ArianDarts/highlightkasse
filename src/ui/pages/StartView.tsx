import { useState, type FormEvent } from "react";
import type { ActiveProfile } from "../../application/profile";
import type { RecentProfileEntry } from "../../application/recentProfiles";
import { APP_VERSION } from "../../version";
import { Modal } from "../components/Modal";
import { ThemeToggle } from "../components/ThemeToggle";

interface StartViewProps {
  /** Legt nach der nativen Speichern-Auswahl ein Profil an. */
  onCreateProfile: (profile: ActiveProfile) => Promise<boolean>;
  /** Öffnet die native Auswahl für eine vorhandene `.hkc`-Datei. */
  onOpenProfile: () => void | Promise<void>;
  /** Lokal gemerkte, zuletzt geöffnete Profile. */
  recentProfiles?: readonly RecentProfileEntry[];
  /** Öffnet ein Profil direkt über seinen gemerkten Pfad. */
  onOpenRecentProfile?: (path: string) => void | Promise<void>;
  busy?: boolean;
  error?: string | null;
}

export function StartView({
  onCreateProfile,
  onOpenProfile,
  recentProfiles = [],
  onOpenRecentProfile,
  busy = false,
  error = null
}: StartViewProps) {
  const [dialog, setDialog] = useState<"new" | null>(null);
  const [name, setName] = useState("");
  const [seasonLabel, setSeasonLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const disabled = busy || submitting;

  const closeDialog = () => {
    if (!disabled) {
      setDialog(null);
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      return;
    }

    const trimmedSeason = seasonLabel.trim();
    setSubmitting(true);
    try {
      const created = await onCreateProfile({
        name: trimmedName,
        seasonLabel: trimmedSeason.length > 0 ? trimmedSeason : null
      });
      if (created) {
        setName("");
        setSeasonLabel("");
        setDialog(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="start">
      <header className="start__header">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            H
          </span>
          <div>
            <p className="brand__name">Highlightkasse</p>
            <p className="brand__subtitle">Premium App</p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <main className="start__main">
        <section className="start__intro" aria-labelledby="start-title">
          <p className="eyebrow">Willkommen</p>
          <h1 id="start-title">Mannschaft verwalten</h1>
          <p className="muted">
            Erstelle eine neue Mannschaftsdatei oder öffne eine bestehende Saison.
            Eine Datei entspricht genau einer Saison.
          </p>
        </section>

        {error && dialog === null ? (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="start__actions">
          <button
            type="button"
            className="action-card action-card--primary"
            onClick={() => setDialog("new")}
            disabled={disabled}
          >
            <span className="action-card__icon" aria-hidden="true">
              +
            </span>
            <span className="action-card__text">
              <strong>Neue Mannschaft</strong>
              <span className="muted">Eine neue Saison anlegen</span>
            </span>
          </button>

          <button
            type="button"
            className="action-card"
            onClick={() => void onOpenProfile()}
            disabled={disabled}
          >
            <span className="action-card__icon" aria-hidden="true">
              ⌂
            </span>
            <span className="action-card__text">
              <strong>Bestehende Mannschaft öffnen</strong>
              <span className="muted">Eine vorhandene .hkc-Datei laden</span>
            </span>
          </button>
        </div>

        <section className="start__recent" aria-labelledby="recent-title">
          <h2 id="recent-title">Zuletzt verwendete Profile</h2>
          {recentProfiles.length === 0 ? (
            <p className="empty-state">
              Noch keine zuletzt verwendeten Profile. Nach dem ersten Öffnen
              erscheinen sie hier für einen schnellen Zugriff.
            </p>
          ) : (
            <ul className="recent-list">
              {recentProfiles.map((profile) => (
                <li key={profile.path}>
                  <button
                    type="button"
                    className="recent-item"
                    onClick={() => void onOpenRecentProfile?.(profile.path)}
                    disabled={disabled || !onOpenRecentProfile}
                  >
                    <span className="recent-item__text">
                      <strong>{profile.profileName}</strong>
                      <span className="muted">
                        {profile.seasonLabel ?? "Keine Saisonbezeichnung"}
                      </span>
                    </span>
                    <span
                      className="recent-item__path"
                      title={profile.path}
                    >
                      {profile.path}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <footer className="start__footer">
        <span>Version {APP_VERSION}</span>
        <span>Offline · lokal gespeichert</span>
      </footer>

      {dialog === "new" ? (
        <Modal
          title="Neue Mannschaft"
          onClose={closeDialog}
          footer={
            <>
              <button
                type="button"
                className="button button--ghost"
                onClick={closeDialog}
                disabled={disabled}
              >
                Abbrechen
              </button>
              <button
                type="submit"
                form="new-team-form"
                className="button button--primary"
                disabled={disabled}
              >
                Mannschaft anlegen
              </button>
            </>
          }
        >
          <form id="new-team-form" className="form" onSubmit={handleCreate}>
            <label className="field">
              <span>
                Profilname <span aria-hidden="true">*</span>
              </span>
              <input
                autoFocus
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="z. B. DC Musterstadt"
              />
            </label>
            <label className="field">
              <span>Saisonbezeichnung (optional)</span>
              <input
                value={seasonLabel}
                onChange={(event) => setSeasonLabel(event.target.value)}
                placeholder="z. B. 2026/27"
              />
            </label>
            <p className="hint">
              Nach dem Bestätigen wird ein Speicherort für die{" "}
              <code>.hkc</code>-Datei gewählt. Die Datei enthält die gesamte
              Saison und kann jederzeit kopiert oder weitergegeben werden.
            </p>
            {error ? (
              <p className="notice notice--error" role="alert">
                {error}
              </p>
            ) : null}
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
