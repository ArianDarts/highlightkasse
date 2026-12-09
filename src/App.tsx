import { useState } from "react";
import {
  ProfileSession,
  type ActiveProfile,
  type ProfileGateway
} from "./application/profile";
import {
  tauriProfileDialogs,
  type ProfileDialogAdapter
} from "./application/profileDialogs";
import {
  createProfileWithDialog,
  openProfileWithDialog
} from "./application/profileWorkflow";
import {
  createBrowserRecentProfileStore,
  type RecentProfileEntry,
  type RecentProfileStore
} from "./application/recentProfiles";
import { tauriProfileGateway } from "./persistence";
import { AppShell } from "./ui/layout/AppShell";
import { describeError } from "./ui/lib/format";
import { StartView } from "./ui/pages/StartView";

const browserRecentProfileStore = createBrowserRecentProfileStore();

interface AppProps {
  /** Produktiv der Tauri-Gateway; für Tests austauschbar. */
  gateway?: ProfileGateway;
  /** Produktiv die nativen Dialoge; für Tests austauschbar. */
  dialogs?: ProfileDialogAdapter;
  /** Produktiv `localStorage`; für Tests austauschbar. */
  recentProfileStore?: RecentProfileStore;
}

export default function App({
  gateway = tauriProfileGateway,
  dialogs = tauriProfileDialogs,
  recentProfileStore = browserRecentProfileStore
}: AppProps = {}) {
  const [session, setSession] = useState<ProfileSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentProfiles, setRecentProfiles] = useState<RecentProfileEntry[]>(
    () => recentProfileStore.load()
  );

  const rememberProfile = (next: ProfileSession) => {
    setRecentProfiles(
      recentProfileStore.record({
        path: next.info.path,
        profileName: next.info.profileName,
        seasonLabel: next.info.seasonLabel,
        lastOpenedAt: new Date().toISOString()
      })
    );
  };

  const run = async (
    action: () => Promise<ProfileSession | null>
  ): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      if (!next) {
        return false;
      }
      setSession(next);
      rememberProfile(next);
      return true;
    } catch (caught) {
      setError(describeError(caught));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProfile = (profile: ActiveProfile): Promise<boolean> =>
    run(() => createProfileWithDialog(gateway, dialogs, profile));

  const handleOpenProfile = async (): Promise<void> => {
    await run(() => openProfileWithDialog(gateway, dialogs));
  };

  const handleOpenRecentProfile = async (path: string): Promise<void> => {
    await run(async () => {
      try {
        return await ProfileSession.open(gateway, path);
      } catch (caught) {
        // Nicht mehr vorhandene oder beschädigte Pfade aus der Liste entfernen.
        setRecentProfiles(recentProfileStore.remove(path));
        throw caught;
      }
    });
  };

  const handleProfileRenamed = (
    profileName: string,
    seasonLabel: string | null
  ) => {
    if (!session) {
      return;
    }
    setRecentProfiles(
      recentProfileStore.updateName(
        session.info.path,
        profileName,
        seasonLabel
      )
    );
  };

  const handleCloseProfile = async () => {
    if (!session) {
      return;
    }
    try {
      // Alle Änderungen sind bereits unmittelbar gespeichert. Das Schließen
      // gibt die native Datei frei, damit anschließend ein anderes Profil
      // geöffnet werden kann.
      await session.close();
      setError(null);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSession(null);
    }
  };

  if (!session) {
    return (
      <StartView
        onCreateProfile={handleCreateProfile}
        onOpenProfile={handleOpenProfile}
        recentProfiles={recentProfiles}
        onOpenRecentProfile={handleOpenRecentProfile}
        busy={busy}
        error={error}
      />
    );
  }

  return (
    <AppShell
      session={session}
      onCloseProfile={handleCloseProfile}
      onProfileRenamed={handleProfileRenamed}
    />
  );
}
