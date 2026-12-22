import { type ReactElement, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { useMusicLibrary } from '@/features/library/hooks/use-music-library';
import type { MusicLibraryState } from '@/features/library/library.types';
import { getAudioPermission } from '@/lib/media-library';
import { Button } from '@/shared/components/Button';
import { SettingsRow } from '@/shared/components/SettingsCard';
import { SourceRadio, type SourceRadioSelection } from '@/shared/components/SourceRadio';
import { Spinner } from '@/shared/components/Spinner';

import { AudioAccessSheet } from './AudioAccessSheet';

const NAME = 'Music on this phone';

function detailFor(state: MusicLibraryState): string {
  switch (state.status) {
    case 'idle':
      return 'Needs access to your audio files';
    case 'checking':
      return 'Checking…';
    case 'ready':
      return 'Songs stored on this phone';
    case 'denied':
      return 'Audio access is off';
    case 'error':
      return state.message;
  }
}

type MusicSourceSettingProps = {
  readonly selection: SourceRadioSelection;
};

export function MusicSourceSetting({ selection }: MusicSourceSettingProps): ReactElement {
  const { state, requestAccess } = useMusicLibrary();
  const [isDenialRead, setIsDenialRead] = useState(false);
  const isDenied = state.status === 'denied';

  useEffect(() => {
    if (!isDenied) return;
    // Access may have been turned on in the phone's settings while Musica was away.
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState !== 'active') return;
      getAudioPermission()
        .then((isGranted) => (isGranted ? requestAccess() : undefined))
        .catch((error: unknown) => console.warn('Failed to check local music access', error));
    });
    return () => subscription.remove();
  }, [isDenied, requestAccess]);

  const handleRequest = (): void => {
    setIsDenialRead(false);
    void requestAccess();
  };

  const handleOpenSettings = (): void => {
    setIsDenialRead(true);
    Linking.openSettings().catch((error: unknown) =>
      console.warn('Failed to open the phone settings', error),
    );
  };

  return (
    <>
      <SettingsRow
        glyph="library-music"
        title={NAME}
        detail={detailFor(state)}
        isSelected={selection.selected}
      >
        <SourceControl state={state} selection={selection} onRequest={handleRequest} />
      </SettingsRow>
      <AudioAccessSheet
        isOpen={isDenied && !isDenialRead}
        onClose={() => setIsDenialRead(true)}
        onOpenSettings={handleOpenSettings}
      />
    </>
  );
}

type SourceControlProps = {
  readonly state: MusicLibraryState;
  readonly selection: SourceRadioSelection;
  readonly onRequest: () => void;
};

function SourceControl({ state, selection, onRequest }: SourceControlProps): ReactElement {
  if (state.status === 'checking') return <Spinner />;
  if (state.status === 'ready') return <SourceRadio label={NAME} {...selection} />;
  return (
    <Button
      size="small"
      label={state.status === 'error' ? 'Try again' : 'Allow'}
      onPress={onRequest}
    />
  );
}
