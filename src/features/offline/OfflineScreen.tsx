import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SortButton } from '@/features/home/components/SortButton';
import { TrackList } from '@/features/home/components/TrackList';
import { getOfflineSortOptions, sortTracks } from '@/features/home/sort.service';
import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import { usePlaylistCollections } from '@/features/playlists/hooks/use-playlist-collections';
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
  const { activeSource } = useActiveMusicSource(isFocused);
  const collections = usePlaylistCollections(activeSource, isFocused, { includePlaylists: false });
  const [searchQuery, setSearchQuery] = useState('');
  const { sortSelection, setSortSelection } = usePersistentSortSelection('offline');
  const hasDownloads = downloads.downloadedTracks.length > 0;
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
    playbackMode,
    cyclePlaybackMode,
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
                  const isLiked = collections.favoriteIds.includes(currentTrack.id);
                  void collections.setFavorite(currentTrack.id, !isLiked).then((updated) => {
                    if (!updated) Alert.alert('Favorites', 'Could not update this favorite.');
                  });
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
  sortButton: {
    position: 'absolute',
    right: 0,
    height: TabBarHeight,
  },
});
