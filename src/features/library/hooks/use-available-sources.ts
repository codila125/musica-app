import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import type { MusicSource } from '@/features/library/library.types';
import { buildAvailableSources } from '@/features/library/source.service';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { getAudioPermission } from '@/lib/media-library';
import { loadConnection } from '@/lib/secure-credentials';
import { subscribeToSourceAvailability } from '@/shared/source-availability-events';

type UseAvailableSources = {
  readonly available: readonly MusicSource[];
  readonly isResolving: boolean;
};

async function isLocalAvailable(): Promise<boolean> {
  // iOS has no expo-media-library music path yet (see Settings), so local
  // never lists there.
  return Platform.OS !== 'ios' && (await getAudioPermission());
}

async function hasConnection(storageKey: string): Promise<boolean> {
  return (await loadConnection(storageKey)) !== null;
}

export function useAvailableSources(): UseAvailableSources {
  const [flags, setFlags] = useState<Readonly<Record<MusicSource, boolean>> | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const refreshTokenRef = useRef(-1);

  useEffect(() => subscribeToSourceAvailability(() => setRefreshToken((token) => token + 1)), []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setRefreshToken((token) => token + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let active = true;
    refreshTokenRef.current = refreshToken;
    setFlags(null);
    void (async () => {
      const results = await Promise.allSettled([
        isLocalAvailable(),
        hasConnection(jellyfinAdapter.storageKey),
        hasConnection(subsonicAdapter.storageKey),
      ]);
      for (const result of results) {
        if (result.status === 'rejected') {
          console.warn('Source availability check failed', result.reason);
        }
      }
      if (active && refreshTokenRef.current === refreshToken) {
        setFlags({
          local: results[0].status === 'fulfilled' && results[0].value,
          jellyfin: results[1].status === 'fulfilled' && results[1].value,
          subsonic: results[2].status === 'fulfilled' && results[2].value,
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshToken]);

  const available = useMemo(() => (flags === null ? [] : buildAvailableSources(flags)), [flags]);

  return { available, isResolving: flags === null };
}
