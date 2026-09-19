import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';

import { TrackList } from '@/features/home/components/TrackList';
import { PlayerBarOverlay } from '@/features/player/components/PlayerBarOverlay';
import { usePlayer } from '@/features/player/hooks/use-player';
import { ThemedView } from '@/shared/components/ThemedView';
import { Spacing } from '@/shared/theme';

import type { TrackDownloadActions } from './offline.types';
import { useDownloads } from './hooks/use-downloads';

export function OfflineScreen() {
  const insets = useSafeAreaInsets();
  const downloads = useDownloads();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    hasNext,
    hasPrevious,
    seekTo,
    toggleTrack,
    playNext,
    playPrevious,
  } = usePlayer(downloads.downloadedTracks, 'offline');

  const downloadActions: TrackDownloadActions = {
    allowRemoveDownload: true,
    isDownloaded: downloads.isDownloaded,
    isDownloading: downloads.isDownloading,
    onDownload: downloads.download,
    onRemoveDownload: downloads.remove,
  };

  return (
    <ThemedView style={styles.container}>
      <TrackList
        tracks={downloads.downloadedTracks}
        currentTrackId={currentTrack?.id ?? null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={insets.top + Spacing.four}
        onTrackPress={toggleTrack}
        downloadActions={downloadActions}
      />
      {currentTrack ? (
        <PlayerBarOverlay
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          hasNext={hasNext}
          hasPrevious={hasPrevious}
          onSeek={seekTo}
          onPressPlayPause={() => toggleTrack(currentTrack)}
          onPressNext={playNext}
          onPressPrevious={playPrevious}
          downloadAction={{
            isDownloaded: downloads.isDownloaded(currentTrack),
            isDownloading: downloads.isDownloading(currentTrack),
            onDownload: () => downloads.download(currentTrack),
          }}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
