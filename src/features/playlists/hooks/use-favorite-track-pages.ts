import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchFavoriteTracksPage,
  fetchPlaylistTracks,
} from '@/features/playlists/remote-playlists.service';
import { TRACK_PAGE_SIZE, type TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';

type FavoriteTrackPagesOptions = {
  readonly playlistId?: string;
  readonly isFocused: boolean;
  readonly query: string;
  readonly sortSelection: SortSelection;
};

type FavoriteTrackPages = {
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
  readonly removeTrack: (trackId: string) => void;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load this collection.';
}

export function useFavoriteTrackPages({
  playlistId,
  isFocused,
  query,
  sortSelection,
}: FavoriteTrackPagesOptions): FavoriteTrackPages {
  const [tracks, setTracks] = useState<readonly Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const tracksRef = useRef<readonly Track[]>([]);
  const offsetRef = useRef(0);
  const loadingRef = useRef(false);
  const loadTokenRef = useRef('');
  const loadSequenceRef = useRef(0);
  const normalizedQuery = query.trim();
  const buildPage = useCallback(
    (offset: number): TrackPage => ({
      offset,
      limit: TRACK_PAGE_SIZE,
      ...(normalizedQuery ? { query: normalizedQuery } : {}),
      sort: { sort: sortSelection.sort, direction: sortSelection.direction },
    }),
    [normalizedQuery, sortSelection.direction, sortSelection.sort],
  );

  const fetchPage = useCallback(
    (page: TrackPage): Promise<readonly Track[]> =>
      playlistId === undefined
        ? fetchFavoriteTracksPage(page)
        : fetchPlaylistTracks('jellyfin', playlistId, page),
    [playlistId],
  );

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const token = `${++loadSequenceRef.current}:${reloadToken}`;
    loadTokenRef.current = token;
    tracksRef.current = [];
    offsetRef.current = 0;
    loadingRef.current = isFocused;
    setTracks([]);
    setHasMore(false);
    setError(null);
    setIsLoadingMore(false);
    setIsLoading(isFocused);
    if (!isFocused) {
      loadingRef.current = false;
      return;
    }

    void fetchPage({ ...buildPage(0), signal: controller.signal })
      .then((page) => {
        if (loadTokenRef.current !== token) return;
        tracksRef.current = page;
        setTracks(page);
        offsetRef.current = page.length;
        setHasMore(page.length === TRACK_PAGE_SIZE);
      })
      .catch((loadError: unknown) => {
        if (loadTokenRef.current === token) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (loadTokenRef.current === token) {
          loadingRef.current = false;
          setIsLoading(false);
        }
      });
    return () => {
      controller.abort();
      loadTokenRef.current = '';
    };
  }, [buildPage, fetchPage, isFocused, reloadToken]);

  const loadMore = useCallback((): void => {
    if (!isFocused || !hasMore || loadingRef.current) return;
    const token = loadTokenRef.current;
    loadingRef.current = true;
    setIsLoadingMore(true);
    void fetchPage({ ...buildPage(offsetRef.current), signal: controllerRef.current?.signal })
      .then((page) => {
        if (loadTokenRef.current !== token) return;
        tracksRef.current = [...tracksRef.current, ...page];
        setTracks(tracksRef.current);
        offsetRef.current += page.length;
        setHasMore(page.length === TRACK_PAGE_SIZE);
      })
      .catch((loadError: unknown) => {
        if (loadTokenRef.current === token) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (loadTokenRef.current === token) {
          loadingRef.current = false;
          setIsLoadingMore(false);
        }
      });
  }, [buildPage, fetchPage, hasMore, isFocused]);

  const retry = useCallback((): void => setReloadToken((current) => current + 1), []);
  const removeTrack = useCallback(
    (trackId: string): void => {
      const nextTracks = tracksRef.current.filter(
        (track) => (playlistId ? track.playlistEntryId : track.id) !== trackId,
      );
      const removedCount = tracksRef.current.length - nextTracks.length;
      if (removedCount === 0) return;
      tracksRef.current = nextTracks;
      offsetRef.current = Math.max(0, offsetRef.current - removedCount);
      setTracks(nextTracks);
    },
    [playlistId],
  );

  return { tracks, isLoading, isLoadingMore, hasMore, error, retry, loadMore, removeTrack };
}
