import { useCallback, useMemo } from 'react';
import { Alert } from 'react-native';
import type { MusicSource } from '@/features/library/library.types';
import type { TrackMenuAction } from '@/features/offline/components/TrackActionMenu';
import { useDownloads } from '@/features/offline/hooks/use-downloads';
import type { TrackDownloadAction, TrackDownloadActions } from '@/features/offline/offline.types';
import { usePlaylistCollections } from '@/features/playlists/hooks/use-playlist-collections';
import type { Track } from '@/shared/types/track';

export type LibraryTrackActions = {
  readonly favoriteTrackIds: ReadonlySet<string>;
  /** Download menu entries; absent for local files, which are already on the device. */
  readonly downloadActions: TrackDownloadActions | undefined;
  readonly getTrackActions: (track: Track) => readonly TrackMenuAction[];
  readonly toggleFavorite: (track: Track) => void;
  readonly downloadActionFor: (track: Track) => TrackDownloadAction | undefined;
};

/** Favorite, playlist and download actions for tracks listed from a library source. */
export function useLibraryTrackActions(
  source: MusicSource | null,
  isFocused: boolean,
): LibraryTrackActions {
  const downloads = useDownloads();
  const collections = usePlaylistCollections(source, isFocused);
  const favoriteTrackIds = useMemo(
    () => new Set(collections.favoriteIds),
    [collections.favoriteIds],
  );
  const canDownload = source !== null && source !== 'local';

  const downloadActions = useMemo<TrackDownloadActions | undefined>(
    () =>
      canDownload
        ? {
            allowRemoveDownload: false,
            isDownloaded: downloads.isDownloaded,
            isDownloading: downloads.isDownloading,
            onDownload: downloads.download,
            onRemoveDownload: downloads.remove,
          }
        : undefined,
    [
      canDownload,
      downloads.download,
      downloads.isDownloaded,
      downloads.isDownloading,
      downloads.remove,
    ],
  );
  const toggleFavorite = useCallback(
    (track: Track): void => {
      void collections.setFavorite(track.id, !favoriteTrackIds.has(track.id)).then((updated) => {
        if (!updated) Alert.alert('Favorites', 'Could not update this favorite.');
      });
    },
    [collections.setFavorite, favoriteTrackIds],
  );
  const playlistActions = useMemo<readonly TrackMenuAction[]>(
    () =>
      collections.playlists.map((playlist) => ({
        id: `playlist-${playlist.id}`,
        title: `Add to ${playlist.name}`,
        onPress: (track) => {
          void collections.addTrack(playlist.id, track.id).then((added) => {
            if (!added) Alert.alert('Playlists', 'Could not add this track to the playlist.');
          });
        },
      })),
    [collections.addTrack, collections.playlists],
  );
  const favoriteActions = useMemo<readonly TrackMenuAction[]>(
    () => [
      {
        id: 'favorite',
        title: 'Remove from Favorites',
        isDestructive: true,
        onPress: toggleFavorite,
      },
      ...playlistActions,
    ],
    [playlistActions, toggleFavorite],
  );
  const addFavoriteActions = useMemo<readonly TrackMenuAction[]>(
    () => [
      { id: 'favorite', title: 'Add to Favorites', onPress: toggleFavorite },
      ...playlistActions,
    ],
    [playlistActions, toggleFavorite],
  );
  const getTrackActions = useCallback(
    (track: Track): readonly TrackMenuAction[] =>
      favoriteTrackIds.has(track.id) ? favoriteActions : addFavoriteActions,
    [addFavoriteActions, favoriteActions, favoriteTrackIds],
  );
  const downloadActionFor = useCallback(
    (track: Track): TrackDownloadAction | undefined =>
      canDownload
        ? {
            isDownloaded: downloads.isDownloaded(track),
            isDownloading: downloads.isDownloading(track),
            onDownload: () => downloads.download(track),
          }
        : undefined,
    [canDownload, downloads],
  );

  return { favoriteTrackIds, downloadActions, getTrackActions, toggleFavorite, downloadActionFor };
}
