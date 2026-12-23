import { useCallback, useEffect, useRef, useState } from 'react';

import type { MusicSource } from '@/features/library/library.types';
import {
  getLocalFavoriteIds,
  setLocalFavoriteMembership,
} from '@/features/playlists/device-collections.store';
import {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist as deleteRemotePlaylist,
  fetchFavoriteTrackIds,
  fetchPlaylists,
  removeTrackFromPlaylist,
  setTrackFavorite,
} from '@/features/playlists/remote-playlists.service';
import type { PlaylistSummary } from '@/shared/types/playlist';

type UsePlaylistCollections = {
  readonly playlists: readonly PlaylistSummary[];
  readonly favoriteIds: readonly string[];
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly refresh: () => void;
  readonly create: (name: string) => Promise<boolean>;
  readonly deletePlaylist: (playlistId: string) => Promise<boolean>;
  readonly addTrack: (playlistId: string, trackId: string) => Promise<boolean>;
  readonly removeTrack: (playlistId: string, entryId: string) => Promise<boolean>;
  readonly setFavorite: (trackId: string, isFavorite: boolean) => Promise<boolean>;
};

type CollectionData = Pick<UsePlaylistCollections, 'playlists' | 'favoriteIds'>;
type UsePlaylistCollectionsOptions = {
  readonly includePlaylists?: boolean;
  readonly includeFavoriteIds?: boolean;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not update playlists.';
}

async function loadCollectionData(
  source: MusicSource | null,
  options: UsePlaylistCollectionsOptions,
  signal?: AbortSignal,
): Promise<CollectionData> {
  if (source === null) return { playlists: [], favoriteIds: [] };
  if (source === 'local') {
    return {
      playlists: [],
      favoriteIds: options.includeFavoriteIds === false ? [] : getLocalFavoriteIds(),
    };
  }
  const [playlists, favoriteIds] = await Promise.all([
    options.includePlaylists === false ? Promise.resolve([]) : fetchPlaylists(source, signal),
    options.includeFavoriteIds === false
      ? Promise.resolve([])
      : fetchFavoriteTrackIds(source, signal),
  ]);
  return { playlists, favoriteIds };
}

function withFavorite(
  ids: readonly string[],
  trackId: string,
  isFavorite: boolean,
): readonly string[] {
  return isFavorite ? [...new Set([...ids, trackId])] : ids.filter((id) => id !== trackId);
}

export function usePlaylistCollections(
  source: MusicSource | null,
  isFocused = true,
  options: UsePlaylistCollectionsOptions = {},
): UsePlaylistCollections {
  const includePlaylists = options.includePlaylists ?? true;
  const includeFavoriteIds = options.includeFavoriteIds ?? true;
  const [playlists, setPlaylists] = useState<readonly PlaylistSummary[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<readonly string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadTokenRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  // Hearts pressed while the ids load, which the answer may not know about yet.
  const changedFavoritesRef = useRef<ReadonlyMap<string, boolean>>(new Map());

  const refresh = useCallback(
    (refreshOptions: UsePlaylistCollectionsOptions = {}): void => {
      if (!isFocused) return;
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const loadToken = ++loadTokenRef.current;
      const loadPlaylists = refreshOptions.includePlaylists ?? includePlaylists;
      const loadFavoriteIds = refreshOptions.includeFavoriteIds ?? includeFavoriteIds;
      if (loadPlaylists) setPlaylists([]);
      if (loadFavoriteIds) {
        changedFavoritesRef.current = new Map();
        setFavoriteIds(source === 'local' ? getLocalFavoriteIds() : []);
      }
      setError(null);
      setIsLoading(source !== null && source !== 'local' && (loadPlaylists || loadFavoriteIds));
      void loadCollectionData(
        source,
        {
          includePlaylists: loadPlaylists,
          includeFavoriteIds: loadFavoriteIds,
        },
        controller.signal,
      )
        .then((data) => {
          if (loadTokenRef.current !== loadToken) return;
          if (loadPlaylists) setPlaylists(data.playlists);
          if (!loadFavoriteIds) return;
          setFavoriteIds(
            [...changedFavoritesRef.current].reduce(
              (ids, [trackId, isFavorite]) => withFavorite(ids, trackId, isFavorite),
              data.favoriteIds,
            ),
          );
        })
        .catch((loadError: unknown) => {
          if (loadTokenRef.current === loadToken) setError(errorMessage(loadError));
        })
        .finally(() => {
          if (loadTokenRef.current === loadToken) setIsLoading(false);
        });
    },
    [includeFavoriteIds, includePlaylists, isFocused, source],
  );

  useEffect(() => {
    refresh();
    return () => {
      controllerRef.current?.abort();
      loadTokenRef.current += 1;
    };
  }, [refresh]);

  const create = useCallback(
    async (name: string): Promise<boolean> => {
      if (source === null || source === 'local' || name.trim().length === 0) return false;
      try {
        await createPlaylist(source, name.trim());
        setError(null);
        refresh({ includePlaylists: true, includeFavoriteIds: false });
        return true;
      } catch (mutationError) {
        setError(errorMessage(mutationError));
        return false;
      }
    },
    [refresh, source],
  );

  const deletePlaylist = useCallback(
    async (playlistId: string): Promise<boolean> => {
      if (source === null || source === 'local') return false;
      try {
        await deleteRemotePlaylist(source, playlistId);
        setPlaylists((current) => current.filter((playlist) => playlist.id !== playlistId));
        setError(null);
        return true;
      } catch (mutationError) {
        setError(errorMessage(mutationError));
        return false;
      }
    },
    [source],
  );

  const addTrack = useCallback(
    async (playlistId: string, trackId: string): Promise<boolean> => {
      if (source === null || source === 'local') return false;
      try {
        await addTrackToPlaylist(source, playlistId, trackId);
        setPlaylists((current) =>
          current.map((playlist) =>
            playlist.id === playlistId
              ? { ...playlist, trackCount: playlist.trackCount + 1 }
              : playlist,
          ),
        );
        setError(null);
        return true;
      } catch (mutationError) {
        setError(errorMessage(mutationError));
        return false;
      }
    },
    [source],
  );

  const removeTrack = useCallback(
    async (playlistId: string, entryId: string): Promise<boolean> => {
      if (source === null || source === 'local') return false;
      try {
        await removeTrackFromPlaylist(source, playlistId, entryId);
        setPlaylists((current) =>
          current.map((playlist) =>
            playlist.id === playlistId
              ? { ...playlist, trackCount: Math.max(0, playlist.trackCount - 1) }
              : playlist,
          ),
        );
        setError(null);
        return true;
      } catch (mutationError) {
        setError(errorMessage(mutationError));
        return false;
      }
    },
    [source],
  );

  const setFavorite = useCallback(
    async (trackId: string, isFavorite: boolean): Promise<boolean> => {
      try {
        if (source === 'local') {
          setLocalFavoriteMembership(trackId, isFavorite);
        } else if (source !== null) {
          await setTrackFavorite(source, trackId, isFavorite);
        } else {
          return false;
        }
        changedFavoritesRef.current = new Map(changedFavoritesRef.current).set(trackId, isFavorite);
        setFavoriteIds((current) => withFavorite(current, trackId, isFavorite));
        setError(null);
        return true;
      } catch (mutationError) {
        setError(errorMessage(mutationError));
        return false;
      }
    },
    [source],
  );

  return {
    playlists,
    favoriteIds,
    isLoading,
    error,
    refresh,
    create,
    deletePlaylist,
    addTrack,
    removeTrack,
    setFavorite,
  };
}
