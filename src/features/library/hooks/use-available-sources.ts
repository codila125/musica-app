import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { loadConnection } from '@/lib/secure-credentials';
import { getAudioPermission } from '@/lib/media-library';

import type { MusicSource } from '../library.types';
import { buildAvailableSources } from '../source.service';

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

  useEffect(() => {
    let active = true;
    void (async () => {
      const [local, jellyfin, subsonic] = await Promise.all([
        isLocalAvailable(),
        hasConnection(jellyfinAdapter.storageKey),
        hasConnection(subsonicAdapter.storageKey),
      ]);
      if (active) {
        setFlags({ local, jellyfin, subsonic });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const available = useMemo(
    () => (flags === null ? [] : buildAvailableSources(flags)),
    [flags],
  );

  return { available, isResolving: flags === null };
}
