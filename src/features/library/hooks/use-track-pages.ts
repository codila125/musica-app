import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { fetchAudioAssets } from '@/lib/media-library';
import { loadConnection } from '@/lib/secure-credentials';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';

import { toTracks } from '../library.service';
import type { MusicSource } from '../library.types';

const PAGE_SIZE = 50;
const PAGE_LOAD_ERROR = 'Could not load tracks. Try again.';

type PageResult =
  | { readonly ok: true; readonly tracks: readonly Track[] }
  | { readonly ok: false; readonly message: string };

type UseTrackPages = {
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
};

async function fetchRemotePage(
  source: 'jellyfin' | 'subsonic',
  page: TrackPage,
): Promise<readonly Track[]> {
  if (source === 'jellyfin') {
    const connection = await loadConnection<JellyfinConnection>(jellyfinAdapter.storageKey);
    if (connection === null) throw new Error('Jellyfin connection is missing.');
    return jellyfinAdapter.fetchTracks(connection, page);
  }
  const connection = await loadConnection<SubsonicConnection>(subsonicAdapter.storageKey);
  if (connection === null) throw new Error('Subsonic connection is missing.');
  return subsonicAdapter.fetchTracks(connection, page);
}

/**
 * Loads a source's tracks one page at a time. `loadMore` appends the next page;
 * `hasMore` is false once a short page comes back. Local assets are fetched once
 * and paged from an in-memory cache; remote sources page over the network.
 */
export function useTrackPages(
  activeSource: MusicSource | null,
  sortSelection?: SortSelection,
): UseTrackPages {
  const [tracks, setTracks] = useState<readonly Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const offsetRef = useRef(0);
  const loadingRef = useRef(false);
  const localCacheRef = useRef<readonly Track[] | null>(null);
  // Identifies the current source load; a page that resolves after the source
  // changed carries a stale token and is discarded.
  const loadTokenRef = useRef('');
  const loadSequenceRef = useRef(0);

  const fetchPage = useCallback(
    async (
      source: MusicSource,
      offset: number,
      sourceSortSelection?: SortSelection,
    ): Promise<PageResult> => {
      try {
        if (source === 'local') {
          if (localCacheRef.current === null) {
            localCacheRef.current = toTracks(await fetchAudioAssets());
          }
          return { ok: true, tracks: localCacheRef.current.slice(offset, offset + PAGE_SIZE) };
        }
        return {
          ok: true,
          tracks: await fetchRemotePage(source, {
            offset,
            limit: PAGE_SIZE,
            ...(source === 'jellyfin' && sourceSortSelection !== undefined
              ? { sort: sourceSortSelection }
              : {}),
          }),
        };
      } catch (error) {
        console.warn('Track page load failed', error);
        return { ok: false, message: PAGE_LOAD_ERROR };
      }
    },
    [],
  );

  const serverSort = activeSource === 'jellyfin' ? sortSelection : undefined;
  const serverSortType = serverSort?.sort;
  const serverSortDirection = serverSort?.direction;
  const serverSortSelection = useMemo(() => {
    if (serverSortType === undefined || serverSortDirection === undefined) return undefined;
    return { sort: serverSortType, direction: serverSortDirection };
  }, [serverSortDirection, serverSortType]);

  useEffect(() => {
    const token = `${++loadSequenceRef.current}:${reloadToken}`;
    loadTokenRef.current = token;
    localCacheRef.current = null;
    offsetRef.current = 0;
    loadingRef.current = activeSource !== null;
    setError(null);
    setIsLoadingMore(false);
    setIsLoading(activeSource !== null);
    setTracks([]);
    setHasMore(false);
    void (async () => {
      if (activeSource === null) {
        loadingRef.current = false;
        return;
      }
      const result = await fetchPage(activeSource, 0, serverSortSelection);
      if (loadTokenRef.current !== token) {
        return;
      }
      if (!result.ok) {
        setError(result.message);
        setIsLoading(false);
        loadingRef.current = false;
        return;
      }
      const page = result.tracks;
      setTracks(page);
      offsetRef.current = page.length;
      setHasMore(page.length === PAGE_SIZE);
      setIsLoading(false);
      loadingRef.current = false;
    })();
  }, [activeSource, fetchPage, reloadToken, serverSortSelection]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || !hasMore || activeSource === null) {
      return;
    }
    loadingRef.current = true;
    const token = loadTokenRef.current;
    setIsLoadingMore(true);
    void (async () => {
      const result = await fetchPage(activeSource, offsetRef.current, serverSortSelection);
      if (loadTokenRef.current !== token) {
        return;
      }
      if (!result.ok) {
        setError(result.message);
        setIsLoadingMore(false);
        loadingRef.current = false;
        return;
      }
      const page = result.tracks;
      setTracks((previous) => [...previous, ...page]);
      offsetRef.current += page.length;
      setHasMore(page.length === PAGE_SIZE);
      setIsLoadingMore(false);
      loadingRef.current = false;
    })();
  }, [activeSource, hasMore, fetchPage, serverSortSelection]);

  const retry = useCallback(() => setReloadToken((token) => token + 1), []);

  return { tracks, isLoading, isLoadingMore, hasMore, error, retry, loadMore };
}
