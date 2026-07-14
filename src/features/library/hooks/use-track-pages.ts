import { useCallback, useEffect, useRef, useState } from 'react';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { fetchAudioAssets } from '@/lib/media-library';
import { loadConnection } from '@/lib/secure-credentials';
import type { TrackPage } from '@/shared/remote-source/remote-source.types';
import type { Track } from '@/shared/types/track';

import { toTracks } from '../library.service';
import type { MusicSource } from '../library.types';

const PAGE_SIZE = 50;

type UseTrackPages = {
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly loadMore: () => void;
};

async function fetchRemotePage(
  source: 'jellyfin' | 'subsonic',
  page: TrackPage,
): Promise<readonly Track[]> {
  if (source === 'jellyfin') {
    const connection = await loadConnection<JellyfinConnection>(jellyfinAdapter.storageKey);
    return connection === null ? [] : jellyfinAdapter.fetchTracks(connection, page);
  }
  const connection = await loadConnection<SubsonicConnection>(subsonicAdapter.storageKey);
  return connection === null ? [] : subsonicAdapter.fetchTracks(connection, page);
}

/**
 * Loads a source's tracks one page at a time. `loadMore` appends the next page;
 * `hasMore` is false once a short page comes back. Local assets are fetched once
 * and paged from an in-memory cache; remote sources page over the network.
 */
export function useTrackPages(activeSource: MusicSource | null): UseTrackPages {
  const [tracks, setTracks] = useState<readonly Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const offsetRef = useRef(0);
  const loadingRef = useRef(false);
  const localCacheRef = useRef<readonly Track[] | null>(null);
  // Identifies the current source load; a page that resolves after the source
  // changed carries a stale token and is discarded.
  const loadTokenRef = useRef(0);

  const fetchPage = useCallback(
    async (source: MusicSource, offset: number): Promise<readonly Track[]> => {
      try {
        if (source === 'local') {
          if (localCacheRef.current === null) {
            localCacheRef.current = toTracks(await fetchAudioAssets());
          }
          return localCacheRef.current.slice(offset, offset + PAGE_SIZE);
        }
        return await fetchRemotePage(source, { offset, limit: PAGE_SIZE });
      } catch (error) {
        console.warn('Track page load failed', error);
        // ponytail: swallow-to-empty on load failure; add an error status if it matters.
        return [];
      }
    },
    [],
  );

  useEffect(() => {
    loadTokenRef.current += 1;
    const token = loadTokenRef.current;
    localCacheRef.current = null;
    offsetRef.current = 0;
    loadingRef.current = true;
    void (async () => {
      if (activeSource === null) {
        setTracks([]);
        setHasMore(false);
        loadingRef.current = false;
        return;
      }
      setIsLoading(true);
      setTracks([]);
      const page = await fetchPage(activeSource, 0);
      if (loadTokenRef.current !== token) {
        return;
      }
      setTracks(page);
      offsetRef.current = page.length;
      setHasMore(page.length === PAGE_SIZE);
      setIsLoading(false);
      loadingRef.current = false;
    })();
  }, [activeSource, fetchPage]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || !hasMore || activeSource === null) {
      return;
    }
    loadingRef.current = true;
    const token = loadTokenRef.current;
    setIsLoadingMore(true);
    void (async () => {
      const page = await fetchPage(activeSource, offsetRef.current);
      if (loadTokenRef.current !== token) {
        return;
      }
      setTracks((previous) => [...previous, ...page]);
      offsetRef.current += page.length;
      setHasMore(page.length === PAGE_SIZE);
      setIsLoadingMore(false);
      loadingRef.current = false;
    })();
  }, [activeSource, hasMore, fetchPage]);

  return { tracks, isLoading, isLoadingMore, hasMore, loadMore };
}
