import { useCallback, useEffect, useRef, useState } from 'react';

import type { MusicSource } from '@/features/library/library.types';
import type { PlaylistSummary } from '@/shared/types/playlist';
import { getLocalFavoriteIds, setLocalFavoriteMembership } from '../device-collections.store';
import {
  addTrackToPlaylist,
  createPlaylist,
  fetchFavoriteTrackIds,
  fetchPlaylists,
  removeTrackFromPlaylist,
  setTrackFavorite,
} from '../remote-playlists.service';

type UsePlaylistCollections = {
  readonly playlists: readonly PlaylistSummary[];
  readonly favoriteIds: readonly string[];
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly refresh: () => void;
  readonly create: (name: string) => Promise<boolean>;
  readonly addTrack: (playlistId: string, trackId: string) => Promise<boolean>;
  readonly removeTrack: (playlistId: string, entryId: string) => Promise<boolean>;
  readonly setFavorite: (trackId: string, isFavorite: boolean) => Promise<boolean>;
};

type CollectionData = Pick<UsePlaylistCollections, 'playlists' | 'favoriteIds'>;
type UsePlaylistCollectionsOptions = {
  readonly includePlaylists?: boolean;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not update playlists.';
}

async function loadCollectionData(
  source: MusicSource | null,
  includePlaylists: boolean,
): Promise<CollectionData> {
  if (source === null) return { playlists: [], favoriteIds: [] };
  if (source === 'local') return { playlists: [], favoriteIds: getLocalFavoriteIds() };
  const [playlists, favoriteIds] = await Promise.all([
    includePlaylists ? fetchPlaylists(source) : Promise.resolve([]),
    fetchFavoriteTrackIds(source),
  ]);
  return { playlists, favoriteIds };
}

export function usePlaylistCollections(
  source: MusicSource | null,
  isFocused = true,
  options: UsePlaylistCollectionsOptions = {},
): UsePlaylistCollections {
  const includePlaylists = options.includePlaylists ?? true;
  const [playlists, setPlaylists] = useState<readonly PlaylistSummary[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<readonly string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadTokenRef = useRef(0);

  const refresh = useCallback((): void => {
    if (!isFocused) return;
    const loadToken = ++loadTokenRef.current;
    setPlaylists([]);
    setFavoriteIds(source === 'local' ? getLocalFavoriteIds() : []);
    setError(null);
    setIsLoading(source !== null && source !== 'local');
    void loadCollectionData(source, includePlaylists)
      .then((data) => {
        if (loadTokenRef.current !== loadToken) return;
        setPlaylists(data.playlists);
        setFavoriteIds(data.favoriteIds);
      })
      .catch((loadError: unknown) => {
        if (loadTokenRef.current === loadToken) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (loadTokenRef.current === loadToken) setIsLoading(false);
      });
  }, [includePlaylists, isFocused, source]);

  useEffect(() => {
    refresh();
    return () => {
      loadTokenRef.current += 1;
    };
  }, [refresh]);

  const create = useCallback(
    async (name: string): Promise<boolean> => {
      if (source === null || source === 'local' || name.trim().length === 0) return false;
      try {
        await createPlaylist(source, name.trim());
        setError(null);
        refresh();
        return true;
      } catch (mutationError) {
        setError(errorMessage(mutationError));
        return false;
      }
    },
    [refresh, source],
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
        setFavoriteIds((current) =>
          isFavorite ? [...new Set([...current, trackId])] : current.filter((id) => id !== trackId),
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

  return {
    playlists,
    favoriteIds,
    isLoading,
    error,
    refresh,
    create,
    addTrack,
    removeTrack,
    setFavorite,
  };
}
