import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { sortTracks } from '@/features/home/sort.service';
import { toTracks } from '@/features/library/library.service';
import { getLocalFavoriteIds } from '@/features/playlists/device-collections.store';
import type { PlaylistCollectionRoute } from '@/features/playlists/playlist.types';
import { withoutPlaylistEntry } from '@/features/playlists/playlist-entries.service';
import {
  fetchFavoriteTracks,
  fetchPlaylistTracks,
} from '@/features/playlists/remote-playlists.service';
import { fetchAudioAssetsByIds } from '@/lib/media-library';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';
import { filterTracksByQuery } from '@/shared/utils/filter-tracks-by-query';

import { useFavoriteTrackPages } from './use-favorite-track-pages';

type CollectionTracksOptions = {
  readonly isFocused: boolean;
  readonly query: string;
  readonly sortSelection: SortSelection;
  /** True once the listener picked an order, which needs every song loaded. */
  readonly hasSelectedSort: boolean;
};

type CollectionTracks = {
  /** The songs to show, searched and sorted. */
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
  /** Takes a removed song off the page. */
  readonly dropTrack: (track: Track) => void;
  /** Every song of the collection, loaded or not. */
  readonly fetchAllTracks: () => Promise<readonly Track[]>;
};

function loadErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load this collection.';
}

async function fetchCollection(
  collection: PlaylistCollectionRoute | null,
  signal?: AbortSignal,
): Promise<readonly Track[]> {
  if (collection === null) throw new Error('This playlist is unavailable.');
  if (collection.kind === 'playlist') {
    // Jellyfin answers in pages unless it is asked for everything.
    const page = signal ? { offset: 0, limit: 50, signal } : undefined;
    return fetchPlaylistTracks(collection.source, collection.playlistId, page);
  }
  return collection.source === 'local'
    ? toTracks(await fetchAudioAssetsByIds(getLocalFavoriteIds()))
    : fetchFavoriteTracks(collection.source, signal);
}

/** The songs of Favorites or a playlist: Jellyfin's in pages, the others all at once. */
export function useCollectionTracks(
  collection: PlaylistCollectionRoute | null,
  { isFocused, query, sortSelection, hasSelectedSort }: CollectionTracksOptions,
): CollectionTracks {
  const [allTracks, setAllTracks] = useState<readonly Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadTokenRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const kind = collection?.kind ?? null;
  const source = collection?.source ?? null;
  const playlistId = collection?.kind === 'playlist' ? collection.playlistId : null;
  // Routes are parsed on every render, so the collection is held by what it says.
  const target = useMemo<PlaylistCollectionRoute | null>(() => {
    if (source === null) return null;
    if (kind === 'favorites') return { kind, source };
    if (playlistId === null || source === 'local') return null;
    return { kind: 'playlist', source, playlistId };
  }, [kind, playlistId, source]);
  const isPaged = source === 'jellyfin';
  const isPagedPlaylist = isPaged && kind === 'playlist';
  const isSortedByServer = isPaged && kind === 'favorites';
  const pages = useFavoriteTrackPages({
    isFocused: isFocused && isPaged,
    playlistId: isPagedPlaylist && playlistId !== null ? playlistId : undefined,
    query,
    sortSelection,
  });
  // A playlist has an order of its own, until the listener asks for another.
  const isSorted = kind === 'favorites' || hasSelectedSort;
  const inOrder = useCallback(
    (songs: readonly Track[]): readonly Track[] =>
      isSorted ? sortTracks(songs, sortSelection) : songs,
    [isSorted, sortSelection],
  );
  const tracks = useMemo(
    () =>
      isSortedByServer
        ? pages.tracks
        : inOrder(filterTracksByQuery(isPagedPlaylist ? pages.tracks : allTracks, query)),
    [allTracks, inOrder, isPagedPlaylist, isSortedByServer, pages.tracks, query],
  );

  const load = useCallback((): void => {
    if (!isFocused || isPaged) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const loadToken = ++loadTokenRef.current;
    setAllTracks([]);
    setError(null);
    setIsLoading(true);
    fetchCollection(target, controller.signal)
      .then((loaded) => {
        if (loadTokenRef.current === loadToken) setAllTracks(loaded);
      })
      .catch((loadError: unknown) => {
        if (loadTokenRef.current === loadToken) setError(loadErrorMessage(loadError));
      })
      .finally(() => {
        if (loadTokenRef.current === loadToken) setIsLoading(false);
      });
  }, [isFocused, isPaged, target]);

  useEffect(() => {
    load();
    return () => {
      controllerRef.current?.abort();
      loadTokenRef.current += 1;
    };
  }, [load]);

  // Playlist endpoints cannot sort or search; finish loading only when the user requests either.
  useEffect(() => {
    if (
      !pages.isLoadingMore &&
      !pages.error &&
      !pages.hasLoadMoreFailed &&
      isPagedPlaylist &&
      (query.trim() || hasSelectedSort) &&
      pages.hasMore
    )
      pages.loadMore();
  }, [
    hasSelectedSort,
    isPagedPlaylist,
    pages.error,
    pages.hasLoadMoreFailed,
    pages.hasMore,
    pages.isLoadingMore,
    pages.loadMore,
    query,
  ]);

  const dropTrack = useCallback(
    (removed: Track): void => {
      const entryId = kind === 'playlist' ? removed.playlistEntryId : undefined;
      if (isPaged) {
        pages.removeTrack(entryId ?? removed.id);
        return;
      }
      setAllTracks((current) =>
        entryId === undefined
          ? current.filter((track) => track.id !== removed.id)
          : withoutPlaylistEntry(current, entryId),
      );
    },
    [isPaged, kind, pages.removeTrack],
  );
  const fetchAllTracks = useCallback(
    (): Promise<readonly Track[]> =>
      isPaged ? fetchCollection(target) : Promise.resolve(allTracks),
    [allTracks, isPaged, target],
  );

  return {
    tracks,
    isLoading: isPaged ? pages.isLoading : isLoading,
    isLoadingMore: isPaged && pages.isLoadingMore,
    hasMore: isPaged && pages.hasMore,
    error: isPaged ? pages.error : error,
    retry: isPaged ? pages.retry : load,
    loadMore: pages.loadMore,
    dropTrack,
    fetchAllTracks,
  };
}
