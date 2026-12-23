import { useCallback, useEffect, useRef, useState } from 'react';

import {
  loadPlaybackMode,
  type PlaybackPreferenceScope,
  savePlaybackMode,
} from '@/features/player/playback-preferences.store';
import type { PlaybackMode } from '@/features/player/player.service';

export type PlaybackModes = Readonly<Record<PlaybackPreferenceScope, PlaybackMode>>;

const SCOPES: readonly PlaybackPreferenceScope[] = ['online', 'offline'];

/** The playback mode of online and of offline listening, the same on every screen. */
export function usePlaybackModes(): {
  readonly modes: PlaybackModes;
  readonly setMode: (scope: PlaybackPreferenceScope, mode: PlaybackMode) => void;
} {
  const [modes, setModes] = useState<PlaybackModes>({ online: 'normal', offline: 'normal' });
  const chosenRef = useRef(new Set<PlaybackPreferenceScope>());

  useEffect(() => {
    let isActive = true;
    for (const scope of SCOPES) {
      void loadPlaybackMode(scope)
        .then((saved) => {
          if (!isActive || chosenRef.current.has(scope)) return;
          setModes((current) =>
            current[scope] === saved ? current : { ...current, [scope]: saved },
          );
        })
        .catch((error: unknown) => {
          console.warn(`Failed to load ${scope} playback mode preference`, error);
        });
    }
    return () => {
      isActive = false;
    };
  }, []);

  const setMode = useCallback((scope: PlaybackPreferenceScope, mode: PlaybackMode): void => {
    chosenRef.current.add(scope);
    setModes((current) => ({ ...current, [scope]: mode }));
    void savePlaybackMode(scope, mode).catch((error: unknown) => {
      console.warn(`Failed to save ${scope} playback mode preference`, error);
    });
  }, []);

  return { modes, setMode };
}
