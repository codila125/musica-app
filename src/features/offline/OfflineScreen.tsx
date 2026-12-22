import { type ReactElement, useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SortButton } from '@/features/home/components/SortButton';
import { TrackList } from '@/features/home/components/TrackList';
import { getOfflineSortOptions, sortTracks } from '@/features/home/sort.service';
import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import { usePlaylistCollections } from '@/features/playlists/hooks/use-playlist-collections';
import { setFavoriteWithAlert } from '@/features/playlists/set-favorite-with-alert';
import { RandomButton } from '@/shared/components/RandomButton';
import { ThemedView } from '@/shared/components/ThemedView';
import { TrackSearch } from '@/shared/components/TrackSearch';
import { useRandomQueue } from '@/shared/hooks/use-random-queue';
import { Spacing, TabBarHeight } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { filterTracksByQuery } from '@/shared/utils/filter-tracks-by-query';
import { sampleRandom } from '@/shared/utils/sample-random';
import { useDownloads } from './hooks/use-downloads';
import type { TrackDownloadActions } from './offline.types';

type OfflineScreenProps = {
  readonly isFocused?: boolean;
};

export function OfflineScreen({ isFocused = true }: OfflineScreenProps): ReactElement {
  const insets = useSafeAreaInsets();
  const downloads = useDownloads();
  const { activeSource } = useActiveMusicSource(isFocused);
  const collections = usePlaylistCollections(activeSource, isFocused, { includePlaylists: false });
  const [searchQuery, setSearchQuery] = useState('');
  const { sortSelection, setSortSelection } = usePersistentSortSelection('offline');
  const hasDownloads = downloads.downloadedTracks.length > 0;
  const tracks = useMemo(
    () => sortTracks(filterTracksByQuery(downloads.downloadedTracks, searchQuery), sortSelection),
    [downloads.downloadedTracks, searchQuery, sortSelection],
  );
  const loadRandomTracks = useCallback(
    async (excludedTrackId: string | null): Promise<readonly Track[]> =>
      sampleRandom(downloads.downloadedTracks, {
        count: downloads.downloadedTracks.length,
        excludedId: excludedTrackId,
      }),
    [downloads.downloadedTracks],
  );
  const randomQueue = useRandomQueue('offline', loadRandomTracks);
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    playbackFailure,
    queueTracks,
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
    playbackMode,
    cyclePlaybackMode,
  } = usePlayerControls(randomQueue.tracks ?? tracks, 'offline', isFocused);
  const handlePressTrack = useCallback(
    (track: Track): void => {
      randomQueue.clear();
      toggleTrack(track);
    },
    [randomQueue.clear, toggleTrack],
  );

  const downloadActions = useMemo<TrackDownloadActions>(
    () => ({
      allowRemoveDownload: true,
      isDownloaded: downloads.isDownloaded,
      isDownloading: downloads.isDownloading,
      onDownload: downloads.download,
      onRemoveDownload: downloads.remove,
    }),
    [downloads.download, downloads.isDownloaded, downloads.isDownloading, downloads.remove],
  );
  return (
    <ThemedView style={styles.container}>
      <TrackList
        tracks={tracks}
        currentTrackId={currentTrack?.id ?? null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={insets.top + TabBarHeight + Spacing.three}
        onTrackPress={handlePressTrack}
        onPlayNext={playTrackNext}
        downloadActions={downloadActions}
      />
      {currentTrack ? (
        <PlayerBarController
          track={currentTrack}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          playbackFailure={playbackFailure}
          hasNext={hasNext}
          hasPrevious={hasPrevious}
          isLiked={
            activeSource === null ? undefined : collections.favoriteIds.includes(currentTrack.id)
          }
          playbackMode={playbackMode}
          onSeek={seekTo}
          onPressPlayPause={toggleCurrentTrack}
          onPressNext={playNext}
          onPressPrevious={playPrevious}
          onPressLike={
            activeSource === null
              ? undefined
              : () => {
                  setFavoriteWithAlert(
                    collections.setFavorite,
                    currentTrack.id,
                    !collections.favoriteIds.includes(currentTrack.id),
                  );
                }
          }
          onPressPlaybackMode={cyclePlaybackMode}
          queueTracks={queueTracks}
          onSelectQueueTrack={toggleTrack}
          onRemoveQueueTrack={removeQueueTrack}
          onReorderQueueTrack={reorderQueueTrack}
          downloadAction={{
            isDownloaded: downloads.isDownloaded(currentTrack),
            isDownloading: downloads.isDownloading(currentTrack),
            onDownload: () => downloads.download(currentTrack),
          }}
        />
      ) : null}
      {hasDownloads ? (
        <View style={[styles.controls, { top: insets.top + Spacing.two }]}>
          <RandomButton
            isLoading={randomQueue.isLoading}
            onPress={() =>
              randomQueue.start({ currentTrackId: currentTrack?.id ?? null, play: toggleTrack })
            }
            style={styles.randomButton}
          />
          <TrackSearch onSubmit={setSearchQuery} />
          <SortButton
            options={getOfflineSortOptions()}
            selection={sortSelection}
            dateLabel="Downloaded"
            onSelect={setSortSelection}
            style={styles.sortButton}
          />
        </View>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  controls: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    alignItems: 'center',
  },
  randomButton: {
    position: 'absolute',
    left: 0,
    height: TabBarHeight,
  },
  sortButton: {
    position: 'absolute',
    right: 0,
    height: TabBarHeight,
  },
});
