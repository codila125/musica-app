import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import {
  fetchAudioAssetMetadata,
  fetchAudioAssets,
  fetchAudioAssetsByIds,
} from '@/lib/media-library';
import { loadConnection } from '@/lib/secure-credentials';
import { TRACK_PAGE_SIZE, type TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';

import { toTracks } from '../library.service';
import type { MusicSource } from '../library.types';

const PAGE_LOAD_ERROR = 'Could not load tracks. Try again.';

type PageResult =
  | { readonly ok: true; readonly tracks: readonly Track[] }
  | { readonly ok: false; readonly message: string };

type LocalSearchCache = {
  readonly query: string;
  sourceOffset: number;
  readonly matchingTracks: Track[];
  hasMoreSource: boolean;
};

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
 * `hasMore` is false once a short page comes back. Local and remote sources are
 * fetched page by page.
 */
export function useTrackPages(
  activeSource: MusicSource | null,
  sortSelection?: SortSelection,
  query = '',
): UseTrackPages {
  const [tracks, setTracks] = useState<readonly Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const requestControllerRef = useRef<AbortController | null>(null);
  const offsetRef = useRef(0);
  const loadingRef = useRef(false);
  // Identifies the current source load; a page that resolves after the source
  // changed carries a stale token and is discarded.
  const loadTokenRef = useRef('');
  const loadSequenceRef = useRef(0);
  const localSearchCacheRef = useRef<LocalSearchCache | null>(null);

  const fetchPage = useCallback(
    async (source: MusicSource, page: TrackPage): Promise<PageResult> => {
      try {
        if (source === 'local') {
          const query = page.query?.trim().toLowerCase() ?? '';
          if (!query) {
            const assets = await fetchAudioAssets({ offset: page.offset, limit: page.limit });
            return { ok: true, tracks: toTracks(assets) };
          }

          let searchCache = localSearchCacheRef.current;
          if (searchCache?.query !== query) {
            searchCache = {
              query,
              sourceOffset: 0,
              matchingTracks: [],
              hasMoreSource: true,
            };
            localSearchCacheRef.current = searchCache;
          }

          const endOffset = page.offset + page.limit;
          while (searchCache.matchingTracks.length < endOffset && searchCache.hasMoreSource) {
            const assets = await fetchAudioAssetMetadata({
              offset: searchCache.sourceOffset,
              limit: TRACK_PAGE_SIZE,
            });
            if (localSearchCacheRef.current !== searchCache) return { ok: true, tracks: [] };
            const matchingIds = assets
              .filter((asset) => asset.filename.toLowerCase().includes(query))
              .map((asset) => asset.id);
            const matches = await fetchAudioAssetsByIds(matchingIds);
            if (localSearchCacheRef.current !== searchCache) return { ok: true, tracks: [] };
            searchCache.matchingTracks.push(...toTracks(matches));
            searchCache.sourceOffset += assets.length;
            searchCache.hasMoreSource = assets.length === TRACK_PAGE_SIZE;
          }

          return {
            ok: true,
            tracks: searchCache.matchingTracks.slice(page.offset, endOffset),
          };
        }
        return { ok: true, tracks: await fetchRemotePage(source, page) };
      } catch (error) {
        if (page.signal?.aborted) return { ok: true, tracks: [] };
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
  const normalizedQuery = query.trim();
  const buildPage = useCallback(
    (source: MusicSource, offset: number): TrackPage => ({
      offset,
      limit: TRACK_PAGE_SIZE,
      ...(normalizedQuery ? { query: normalizedQuery } : {}),
      ...(source === 'jellyfin' && serverSortSelection !== undefined
        ? { sort: serverSortSelection }
        : {}),
    }),
    [normalizedQuery, serverSortSelection],
  );

  useEffect(() => {
    const controller = new AbortController();
    requestControllerRef.current = controller;
    const token = `${++loadSequenceRef.current}:${reloadToken}`;
    loadTokenRef.current = token;
    localSearchCacheRef.current = null;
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
      const result = await fetchPage(activeSource, {
        ...buildPage(activeSource, 0),
        signal: controller.signal,
      });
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
      setHasMore(page.length === TRACK_PAGE_SIZE);
      setIsLoading(false);
      loadingRef.current = false;
    })();
    return () => {
      controller.abort();
      loadTokenRef.current = '';
      localSearchCacheRef.current = null;
    };
  }, [activeSource, buildPage, fetchPage, reloadToken]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || !hasMore || activeSource === null) {
      return;
    }
    loadingRef.current = true;
    const token = loadTokenRef.current;
    setIsLoadingMore(true);
    void (async () => {
      const result = await fetchPage(activeSource, {
        ...buildPage(activeSource, offsetRef.current),
        signal: requestControllerRef.current?.signal,
      });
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
      setHasMore(page.length === TRACK_PAGE_SIZE);
      setIsLoadingMore(false);
      loadingRef.current = false;
    })();
  }, [activeSource, buildPage, fetchPage, hasMore]);

  const retry = useCallback(() => setReloadToken((token) => token + 1), []);

  return { tracks, isLoading, isLoadingMore, hasMore, error, retry, loadMore };
}
