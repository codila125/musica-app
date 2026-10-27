import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMusicSource } from '@/features/library/hooks/use-music-source';
import { fetchRandomTracks } from '@/features/library/random-tracks.service';
import type { TrackMenuAction } from '@/features/offline/components/TrackActionMenu';
import { useDownloads } from '@/features/offline/hooks/use-downloads';
import type { TrackDownloadActions } from '@/features/offline/offline.types';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import { usePlaylistCollections } from '@/features/playlists/hooks/use-playlist-collections';
import { RandomButton } from '@/shared/components/RandomButton';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { TrackSearch } from '@/shared/components/TrackSearch';
import { useRandomQueue } from '@/shared/hooks/use-random-queue';
import { useTheme } from '@/shared/hooks/use-theme';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { SortButton } from './components/SortButton';
import { TrackList } from './components/TrackList';
import { getSortOptions } from './sort.service';

type HomeScreenProps = {
  readonly isFocused?: boolean;
};

export function HomeScreen({ isFocused = true }: HomeScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const { sortSelection, setSortSelection } = usePersistentSortSelection('online');
  const { activeSource, tracks, isLoading, isLoadingMore, hasMore, error, retry, loadMore } =
    useMusicSource(sortSelection, isFocused, searchQuery);
  const downloads = useDownloads();
  const collections = usePlaylistCollections(activeSource, isFocused);
  const favoriteTrackIds = useMemo(
    () => new Set(collections.favoriteIds),
    [collections.favoriteIds],
  );
  const sortOptions = getSortOptions(activeSource);
  const loadRandomTracks = useCallback(
    (excludedTrackId: string | null): Promise<readonly Track[]> =>
      activeSource === null
        ? Promise.resolve([])
        : fetchRandomTracks(activeSource, excludedTrackId),
    [activeSource],
  );
  const randomQueue = useRandomQueue(activeSource, loadRandomTracks);
  const {
    currentTrack,
    isPlaying,
    queueTracks,
    hasNext,
    hasPrevious,
    playbackMode,
    seekTo,
    toggleCurrentTrack,
    toggleTrack,
    playTrackNext,
    removeQueueTrack,
    reorderQueueTrack,
    playNext,
    playPrevious,
    cyclePlaybackMode,
  } = usePlayerControls(randomQueue.tracks ?? tracks, activeSource, isFocused);
  const handlePressTrack = useCallback(
    (track: Track): void => {
      randomQueue.clear();
      toggleTrack(track);
    },
    [randomQueue.clear, toggleTrack],
  );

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

  if (activeSource === null) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedView type="backgroundElement" style={styles.hintBox}>
          <View style={styles.hintRow}>
            <ThemedText type="small">No music source</ThemedText>
            <ThemedView type="backgroundSelected" style={styles.hintCode}>
              <ThemedText type="small">Set one up in Settings</ThemedText>
            </ThemedView>
          </View>
        </ThemedView>
      </ThemedView>
    );
  }

  // Controls float over the top; the list scrolls the full height beneath them
  // and beneath the native tab bar, so both read as translucent overlays.
  const overlayTop = insets.top + Spacing.two;
  const contentPaddingTop = overlayTop + TabBarHeight + Spacing.three;

  return (
    <ThemedView style={styles.container}>
      {isLoading ? (
        <ActivityIndicator style={{ marginTop: contentPaddingTop }} />
      ) : error ? (
        <ThemedView
          style={[
            styles.errorState,
            {
              paddingTop: contentPaddingTop,
            },
          ]}
        >
          <ThemedText type="small" themeColor="textSecondary">
            {error}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={[styles.retryButton, { backgroundColor: theme.backgroundSelected }]}
          >
            <ThemedText type="smallBold">Try again</ThemedText>
          </Pressable>
        </ThemedView>
      ) : (
        <TrackList
          tracks={tracks}
          currentTrackId={currentTrack?.id ?? null}
          isLoadingMore={isLoadingMore}
          hasMore={hasMore}
          contentPaddingTop={contentPaddingTop}
          onLoadMore={loadMore}
          onTrackPress={handlePressTrack}
          onPlayNext={playTrackNext}
          downloadActions={activeSource === 'local' ? undefined : downloadActions}
          getTrackActions={getTrackActions}
        />
      )}

      <LinearGradient
        pointerEvents="none"
        colors={[theme.background, `${theme.background}00`]}
        style={[styles.fade, { top: 0, height: contentPaddingTop }]}
      />
      {currentTrack ? (
        <PlayerBarController
          track={currentTrack}
          isPlaying={isPlaying}
          hasNext={hasNext}
          hasPrevious={hasPrevious}
          isLiked={favoriteTrackIds.has(currentTrack.id)}
          playbackMode={playbackMode}
          onSeek={seekTo}
          onPressPlayPause={toggleCurrentTrack}
          onPressNext={playNext}
          onPressPrevious={playPrevious}
          onPressLike={() => {
            const isLiked = favoriteTrackIds.has(currentTrack.id);
            void collections.setFavorite(currentTrack.id, !isLiked).then((updated) => {
              if (!updated) Alert.alert('Favorites', 'Could not update this favorite.');
            });
          }}
          onPressPlaybackMode={cyclePlaybackMode}
          queueTracks={queueTracks}
          onSelectQueueTrack={toggleTrack}
          onRemoveQueueTrack={removeQueueTrack}
          onReorderQueueTrack={reorderQueueTrack}
          downloadAction={
            activeSource === 'local'
              ? undefined
              : {
                  isDownloaded: downloads.isDownloaded(currentTrack),
                  isDownloading: downloads.isDownloading(currentTrack),
                  onDownload: () => downloads.download(currentTrack),
                }
          }
        />
      ) : null}

      <View style={[styles.controlsOverlay, { top: overlayTop }]} pointerEvents="box-none">
        <RandomButton
          isLoading={randomQueue.isLoading}
          onPress={() =>
            randomQueue.start({ currentTrackId: currentTrack?.id ?? null, play: toggleTrack })
          }
          style={styles.randomHost}
        />
        {sortOptions.length > 0 ? (
          <SortButton
            options={sortOptions}
            selection={sortSelection}
            dateLabel="Date added"
            onSelect={setSortSelection}
            style={styles.sortHost}
          />
        ) : null}
        <TrackSearch onSubmit={setSearchQuery} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  hintBox: {
    alignSelf: 'stretch',
    maxWidth: MaxContentWidth,
    padding: Spacing.four,
    borderRadius: Spacing.four,
  },
  hintRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  hintCode: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
  },
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  retryButton: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  controlsOverlay: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    alignItems: 'center',
  },
  randomHost: {
    position: 'absolute',
    left: 0,
    height: TabBarHeight,
  },
  sortHost: {
    position: 'absolute',
    right: 0,
    height: TabBarHeight,
  },
});
