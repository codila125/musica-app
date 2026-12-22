import { useCallback, useMemo } from 'react';

import type { MusicSource } from '@/features/library/library.types';
import type {
  TrackMenuAction,
  TrackPlaylistActions,
} from '@/features/offline/components/track-menu-entries';
import { useDownloads } from '@/features/offline/hooks/use-downloads';
import type { TrackDownloadAction, TrackDownloadActions } from '@/features/offline/offline.types';
import { usePlaylistCollections } from '@/features/playlists/hooks/use-playlist-collections';
import { setFavoriteWithNotice } from '@/features/playlists/set-favorite-with-notice';
import { showNotice } from '@/shared/overlays/notice.store';
import type { Track } from '@/shared/types/track';

export type LibraryTrackActions = {
  /** The source's playlists and Favorites themselves, for pages that change them. */
  readonly collections: ReturnType<typeof usePlaylistCollections>;
  readonly favoriteTrackIds: ReadonlySet<string>;
  /** Download menu entries; absent for local files, which are already on the device. */
  readonly downloadActions: TrackDownloadActions | undefined;
  /** The server's playlists; absent for local files, which can't be in one. */
  readonly playlistActions: TrackPlaylistActions | undefined;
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
  const isRemote = source !== null && source !== 'local';

  const downloadActions = useMemo<TrackDownloadActions | undefined>(
    () =>
      isRemote
        ? {
            allowRemoveDownload: false,
            isDownloaded: downloads.isDownloaded,
            isDownloading: downloads.isDownloading,
            onDownload: downloads.download,
            onRemoveDownload: downloads.remove,
          }
        : undefined,
    [
      isRemote,
      downloads.download,
      downloads.isDownloaded,
      downloads.isDownloading,
      downloads.remove,
    ],
  );
  const toggleFavorite = useCallback(
    (track: Track): void => {
      setFavoriteWithNotice(collections.setFavorite, track.id, !favoriteTrackIds.has(track.id));
    },
    [collections.setFavorite, favoriteTrackIds],
  );
  const playlistActions = useMemo<TrackPlaylistActions | undefined>(
    () =>
      isRemote
        ? {
            playlists: collections.playlists,
            isLoading: collections.isLoading,
            onAddToPlaylist: (playlistId, track) => {
              void collections.addTrack(playlistId, track.id).then((added) => {
                if (added) return;
                showNotice({ glyph: 'error', title: 'Couldn’t add this song to the playlist' });
              });
            },
            onCreatePlaylist: collections.create,
          }
        : undefined,
    [
      isRemote,
      collections.addTrack,
      collections.create,
      collections.isLoading,
      collections.playlists,
    ],
  );
  const getTrackActions = useCallback(
    (track: Track): readonly TrackMenuAction[] => {
      const isFavorite = favoriteTrackIds.has(track.id);
      return [
        {
          id: 'favorite',
          title: isFavorite ? 'Remove from Favorites' : 'Add to Favorites',
          glyph: 'favorite',
          isSelected: isFavorite,
          onPress: toggleFavorite,
        },
      ];
    },
    [favoriteTrackIds, toggleFavorite],
  );
  const downloadActionFor = useCallback(
    (track: Track): TrackDownloadAction | undefined =>
      isRemote
        ? {
            isDownloaded: downloads.isDownloaded(track),
            isDownloading: downloads.isDownloading(track),
            onDownload: () => downloads.download(track),
          }
        : undefined,
    [isRemote, downloads],
  );

  return {
    collections,
    favoriteTrackIds,
    downloadActions,
    playlistActions,
    getTrackActions,
    toggleFavorite,
    downloadActionFor,
  };
}
