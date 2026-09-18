import { useCallback, useEffect, useState } from 'react';

import { fetchAudioAssets, getAudioPermission, requestAudioPermission } from '@/lib/media-library';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';

import { toTracks } from '../library.service';
import type { MusicLibraryState } from '../library.types';

type UseMusicLibrary = {
  readonly state: MusicLibraryState;
  readonly requestAccess: () => Promise<void>;
};

const LOCAL_LIBRARY_ERROR = 'Could not load local music. Try again.';

export function useMusicLibrary(): UseMusicLibrary {
  const [state, setState] = useState<MusicLibraryState>({ status: 'idle' });

  const scan = useCallback(async () => {
    setState({ status: 'scanning' });
    try {
      const records = await fetchAudioAssets();
      setState({ status: 'ready', tracks: toTracks(records) });
    } catch (error) {
      console.warn('Failed to scan local music', error);
      setState({ status: 'error', message: LOCAL_LIBRARY_ERROR });
    }
  }, []);

  const requestAccess = useCallback(async () => {
    try {
      const granted = await requestAudioPermission();
      notifySourceAvailabilityChanged();
      if (!granted) {
        setState({ status: 'denied' });
        return;
      }
      await scan();
    } catch (error) {
      console.warn('Failed to request local music access', error);
      setState({ status: 'error', message: LOCAL_LIBRARY_ERROR });
    }
  }, [scan]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const granted = await getAudioPermission();
        if (active && granted) {
          await scan();
        }
      } catch (error) {
        console.warn('Failed to check local music access', error);
        if (active) setState({ status: 'error', message: LOCAL_LIBRARY_ERROR });
      }
    })();
    return () => {
      active = false;
    };
  }, [scan]);

  return { state, requestAccess };
}
