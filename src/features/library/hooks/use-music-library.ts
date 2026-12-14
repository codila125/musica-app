import { useCallback, useEffect, useState } from 'react';
import type { MusicLibraryState } from '@/features/library/library.types';
import { getAudioPermission, requestAudioPermission } from '@/lib/media-library';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';

type UseMusicLibrary = {
  readonly state: MusicLibraryState;
  readonly requestAccess: () => Promise<void>;
};

const LOCAL_PERMISSION_ERROR = 'Could not check local music access. Try again.';

export function useMusicLibrary(): UseMusicLibrary {
  const [state, setState] = useState<MusicLibraryState>({ status: 'idle' });

  const requestAccess = useCallback(async () => {
    setState({ status: 'checking' });
    try {
      const granted = await requestAudioPermission();
      notifySourceAvailabilityChanged();
      setState(granted ? { status: 'ready' } : { status: 'denied' });
    } catch (error) {
      console.warn('Failed to request local music access', error);
      setState({ status: 'error', message: LOCAL_PERMISSION_ERROR });
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const granted = await getAudioPermission();
        if (active) setState(granted ? { status: 'ready' } : { status: 'idle' });
      } catch (error) {
        console.warn('Failed to check local music access', error);
        if (active) setState({ status: 'error', message: LOCAL_PERMISSION_ERROR });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return { state, requestAccess };
}
