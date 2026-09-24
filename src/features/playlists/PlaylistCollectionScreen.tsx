import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrackList } from '@/features/home/components/TrackList';
import { toTracks } from '@/features/library/library.service';
import type { TrackMenuAction } from '@/features/offline/components/TrackActionMenu';
import { useDownloads } from '@/features/offline/hooks/use-downloads';
import type { TrackDownloadAction, TrackDownloadActions } from '@/features/offline/offline.types';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import { getLocalFavoriteIds } from '@/features/playlists/device-collections.store';
import { fetchAudioAssets } from '@/lib/media-library';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { Spacing, TabBarHeight } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

import { usePlaylistCollections } from './hooks/use-playlist-collections';
import type { PlaylistCollectionRoute } from './playlist.types';
import { orderTracksByIds } from './playlists.service';
import { fetchFavoriteTracks, fetchPlaylistTracks } from './remote-playlists.service';

const PAGE_TITLE_LINE_HEIGHT = 52;

type PlaylistCollectionScreenProps = {
  readonly collection: PlaylistCollectionRoute | null;
  readonly isFocused?: boolean;
  readonly onBack: () => void;
};

function collectionTitle(
  collection: PlaylistCollectionRoute | null,
  playlists: ReturnType<typeof usePlaylistCollections>['playlists'],
): string {
  if (collection?.kind === 'favorites') return 'Favorites';
  if (collection?.kind === 'playlist') {
    return (
      playlists.find((playlist) => playlist.id === collection.playlistId)?.name ??
      collection.playlistName ??
      'Playlist'
    );
  }
  return 'Playlist';
}

function loadErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load this collection.';
}

export function PlaylistCollectionScreen({
  collection,
  isFocused = true,
  onBack,
}: PlaylistCollectionScreenProps) {
  const insets = useSafeAreaInsets();
  const downloads = useDownloads();
  const [tracks, setTracks] = useState<readonly Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadTokenRef = useRef(0);
  const source = collection?.source ?? null;
  const kind = collection?.kind ?? null;
  const playlistId = collection?.kind === 'playlist' ? collection.playlistId : null;
  const collections = usePlaylistCollections(source, isFocused);
  const title = collectionTitle(collection, collections.playlists);
  const contentPaddingTop = insets.top + Spacing.four + PAGE_TITLE_LINE_HEIGHT + Spacing.four;
  const sourceKey =
    collection?.kind === 'playlist'
      ? `playlist:${collection.source}:${collection.playlistId}`
      : `favorites:${source ?? 'none'}`;
  const {
    currentTrack,
    isPlaying,
    queueTracks,
    isShuffled,
    hasNext,
    hasPrevious,
    seekTo,
    toggleCurrentTrack,
    toggleTrack,
    playTrackNext,
    removeQueueTrack,
    reorderQueueTrack,
    playNext,
    playPrevious,
    toggleShuffle,
  } = usePlayerControls(tracks, sourceKey, isFocused);

  const loadTracks = useCallback((): void => {
    if (!isFocused) return;
    const loadToken = ++loadTokenRef.current;
    setTracks([]);
    setError(null);
    setIsLoading(false);
    if (kind === null) {
      setError('This playlist is unavailable.');
      return;
    }

    setIsLoading(true);
    void (async () => {
      try {
        let nextTracks: readonly Track[];
        if (kind === 'favorites' && source === 'local') {
          nextTracks = orderTracksByIds(toTracks(await fetchAudioAssets()), getLocalFavoriteIds());
        } else if (kind === 'favorites' && (source === 'jellyfin' || source === 'subsonic')) {
          nextTracks = await fetchFavoriteTracks(source);
        } else if (
          kind === 'playlist' &&
          playlistId !== null &&
          (source === 'jellyfin' || source === 'subsonic')
        ) {
          nextTracks = await fetchPlaylistTracks(source, playlistId);
        } else {
          throw new Error('This playlist is unavailable.');
        }
        if (loadTokenRef.current === loadToken) setTracks(nextTracks);
      } catch (loadError) {
        if (loadTokenRef.current === loadToken) setError(loadErrorMessage(loadError));
      } finally {
        if (loadTokenRef.current === loadToken) setIsLoading(false);
      }
    })();
  }, [isFocused, kind, playlistId, source]);

  useEffect(() => {
    loadTracks();
    return () => {
      loadTokenRef.current += 1;
    };
  }, [loadTracks]);

  const downloadActions = useMemo<TrackDownloadActions>(
    () => ({
      allowRemoveDownload: false,
      isDownloaded: downloads.isDownloaded,
      isDownloading: downloads.isDownloading,
      onDownload: downloads.download,
      onRemoveDownload: downloads.remove,
    }),
    [downloads.download, downloads.isDownloaded, downloads.isDownloading, downloads.remove],
  );

  const removeTrack = useCallback(
    (track: Track): void => {
      const entryId = kind === 'playlist' ? track.playlistEntryId : undefined;
      const remove = async (): Promise<void> => {
        let removed = false;
        if (kind === 'favorites' && source !== null) {
          removed = await collections.setFavorite(track.id, false);
        } else if (kind === 'playlist' && playlistId && track.playlistEntryId) {
          removed = await collections.removeTrack(playlistId, track.playlistEntryId);
        }
        if (removed) {
          setTracks((current) =>
            current.filter((currentTrack) =>
              entryId !== undefined
                ? currentTrack.playlistEntryId !== entryId
                : currentTrack.id !== track.id,
            ),
          );
        } else {
          Alert.alert('Playlists', 'Could not remove this song.');
        }
      };
      void remove();
    },
    [collections.removeTrack, collections.setFavorite, kind, playlistId, source],
  );

  const getTrackActions = useCallback(
    (track: Track): readonly TrackMenuAction[] => {
      if (kind === 'favorites') {
        return [
          {
            id: 'remove-favorite',
            title: 'Remove from Favorites',
            isDestructive: true,
            onPress: removeTrack,
          },
        ];
      }
      return kind === 'playlist' && track.playlistEntryId
        ? [
            {
              id: 'remove-playlist-track',
              title: 'Remove from Playlist',
              isDestructive: true,
              onPress: removeTrack,
            },
          ]
        : [];
    },
    [kind, removeTrack],
  );

  const currentTrackDownloadAction: TrackDownloadAction | undefined =
    currentTrack && source !== null
      ? {
          isDownloaded: downloads.isDownloaded(currentTrack),
          isDownloading: downloads.isDownloading(currentTrack),
          onDownload: () => downloads.download(currentTrack),
        }
      : undefined;

  return (
    <ThemedView style={styles.container}>
      {isLoading ? (
        <ActivityIndicator style={{ marginTop: contentPaddingTop }} />
      ) : error ? (
        <View style={[styles.errorState, { paddingTop: contentPaddingTop }]}>
          <ThemedText type="small" themeColor="textSecondary">
            {error}
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={loadTracks}>
            <ThemedText type="smallBold">Try again</ThemedText>
          </Pressable>
        </View>
      ) : (
        <TrackList
          tracks={tracks}
          currentTrackId={currentTrack?.id ?? null}
          isLoadingMore={false}
          hasMore={false}
          contentPaddingTop={contentPaddingTop}
          onTrackPress={toggleTrack}
          onPlayNext={playTrackNext}
          downloadActions={downloadActions}
          getTrackActions={getTrackActions}
        />
      )}

      <View style={[styles.header, { top: insets.top + Spacing.four }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Playlists"
          onPress={onBack}
          style={styles.backButton}
        >
          <ThemedText type="subtitle" style={styles.backArrow}>
            ‹
          </ThemedText>
        </Pressable>
        <ThemedText type="title" numberOfLines={1} style={styles.headerTitle}>
          {title}
        </ThemedText>
      </View>

      {currentTrack ? (
        <PlayerBarController
          track={currentTrack}
          isPlaying={isPlaying}
          hasNext={hasNext}
          hasPrevious={hasPrevious}
          isShuffled={isShuffled}
          onSeek={seekTo}
          onPressPlayPause={toggleCurrentTrack}
          onPressNext={playNext}
          onPressPrevious={playPrevious}
          onPressShuffle={toggleShuffle}
          queueTracks={queueTracks}
          onSelectQueueTrack={toggleTrack}
          onRemoveQueueTrack={removeQueueTrack}
          onReorderQueueTrack={reorderQueueTrack}
          downloadAction={currentTrackDownloadAction}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    minHeight: PAGE_TITLE_LINE_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  backButton: {
    width: TabBarHeight,
    height: TabBarHeight,
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 38,
    lineHeight: 44,
  },
  headerTitle: {
    flex: 1,
  },
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
});
