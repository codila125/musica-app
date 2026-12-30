import { useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { checkForUpdate, type UpdateOutcome } from '@/features/app-update/check-for-update';
import { APK_DOWNLOAD_URL } from '@/features/app-update/latest-release';
import { readAppEnvironment } from '@/lib/app-environment';
import { restartApp } from '@/lib/app-update';
import { openExternalUrl } from '@/lib/external-share';
import { showNotice } from '@/shared/overlays/notice.store';

export type UpdateState =
  | { readonly status: 'idle' }
  | { readonly status: 'checking' }
  | UpdateOutcome;

export function describeUpdate(state: UpdateState): string | undefined {
  switch (state.status) {
    case 'idle':
      return undefined;
    case 'checking':
      return 'Looking for updates…';
    case 'ready':
      return 'Update downloaded. Restarting stops the music.';
    case 'available':
      return `Version ${state.version} is available`;
    case 'upToDate':
      return 'Musica is up to date';
    case 'failed':
      return 'Couldn’t check for updates. Try again.';
  }
}

async function attempt(action: () => Promise<unknown>, failure: string): Promise<void> {
  try {
    await action();
  } catch (error: unknown) {
    console.warn(failure, error);
    showNotice({ glyph: 'error', title: failure, message: 'Try again.' });
  }
}

type AppUpdate = {
  readonly installedVersion: string | null;
  readonly state: UpdateState;
  readonly check: () => void;
  readonly restart: () => void;
  readonly download: () => void;
};

export function useAppUpdate(): AppUpdate {
  const [app] = useState(readAppEnvironment);
  const [state, setState] = useState<UpdateState>({ status: 'idle' });
  const isChecking = useRef(false);

  async function runCheck(): Promise<void> {
    // A second press can land before the busy button is drawn.
    if (isChecking.current) return;
    isChecking.current = true;
    setState({ status: 'checking' });
    const outcome = await checkForUpdate(app);
    isChecking.current = false;
    setState(outcome);
    const message = describeUpdate(outcome);
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }

  async function openDownload(): Promise<void> {
    await openExternalUrl(APK_DOWNLOAD_URL);
    // An over-the-air update that failed to arrive before can then be looked for again.
    setState({ status: 'idle' });
  }

  return {
    installedVersion: app.appVersion,
    state,
    check: () => void runCheck(),
    restart: () => void attempt(restartApp, 'Couldn’t restart'),
    download: () => void attempt(openDownload, 'Couldn’t open the download'),
  };
}
