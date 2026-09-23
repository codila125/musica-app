import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SortButton } from '@/features/home/components/SortButton';
import { TrackList } from '@/features/home/components/TrackList';
import { getOfflineSortOptions, sortTracks } from '@/features/home/sort.service';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import { ShuffleButton } from '@/features/player/components/ShuffleButton';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import { ThemedView } from '@/shared/components/ThemedView';
import { TrackSearch } from '@/shared/components/TrackSearch';
import { Spacing, TabBarHeight } from '@/shared/theme';
import { filterTracksByQuery } from '@/shared/utils/filter-tracks-by-query';
import { useDownloads } from './hooks/use-downloads';
import type { TrackDownloadActions } from './offline.types';

type OfflineScreenProps = {
  readonly isFocused?: boolean;
};

export function OfflineScreen({ isFocused = true }: OfflineScreenProps) {
  const insets = useSafeAreaInsets();
  const downloads = useDownloads();
  const [searchQuery, setSearchQuery] = useState('');
  const { sortSelection, setSortSelection } = usePersistentSortSelection('offline');
  const tracks = useMemo(
    () => sortTracks(filterTracksByQuery(downloads.downloadedTracks, searchQuery), sortSelection),
    [downloads.downloadedTracks, searchQuery, sortSelection],
  );
  const {
    currentTrack,
    isPlaying,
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
    isShuffled,
    toggleShuffle,
  } = usePlayerControls(tracks, 'offline', isFocused);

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
        onTrackPress={toggleTrack}
        onPlayNext={playTrackNext}
        downloadActions={downloadActions}
      />
      {currentTrack ? (
        <PlayerBarController
          track={currentTrack}
          isPlaying={isPlaying}
          hasNext={hasNext}
          hasPrevious={hasPrevious}
          onSeek={seekTo}
          onPressPlayPause={toggleCurrentTrack}
          onPressNext={playNext}
          onPressPrevious={playPrevious}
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
      <View style={[styles.controls, { top: insets.top + Spacing.two }]}>
        <SortButton
          options={getOfflineSortOptions()}
          selection={sortSelection}
          dateLabel="Downloaded"
          onSelect={setSortSelection}
          style={styles.controlButton}
        />
        <TrackSearch onSubmit={setSearchQuery} />
        <ShuffleButton
          isShuffled={isShuffled}
          onPress={toggleShuffle}
          style={styles.controlButton}
        />
      </View>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  controlButton: {
    height: TabBarHeight,
  },
});
