import { useCallback, useEffect, useState } from 'react';

import {
  fetchAudioAssets,
  getAudioPermission,
  requestAudioPermission,
} from '@/lib/media-library';

import { toTracks } from '../library.service';
import type { MusicLibraryState } from '../library.types';

type UseMusicLibrary = {
  readonly state: MusicLibraryState;
  readonly requestAccess: () => Promise<void>;
};

export function useMusicLibrary(): UseMusicLibrary {
  const [state, setState] = useState<MusicLibraryState>({ status: 'idle' });

  const scan = useCallback(async () => {
    setState({ status: 'scanning' });
    const records = await fetchAudioAssets();
    setState({ status: 'ready', tracks: toTracks(records) });
  }, []);

  const requestAccess = useCallback(async () => {
    const granted = await requestAudioPermission();
    if (!granted) {
      setState({ status: 'denied' });
      return;
    }
    await scan();
  }, [scan]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const granted = await getAudioPermission();
      if (active && granted) {
        await scan();
      }
    })();
    return () => {
      active = false;
    };
  }, [scan]);

  return { state, requestAccess };
}
