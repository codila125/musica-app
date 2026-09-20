import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SourceDropdown } from '@/features/library/components/SourceDropdown';
import { useMusicSource } from '@/features/library/hooks/use-music-source';
import type { TrackDownloadActions } from '@/features/offline/offline.types';
import { useDownloads } from '@/features/offline/hooks/use-downloads';
import { PlayerBarOverlay } from '@/features/player/components/PlayerBarOverlay';
import { ShuffleButton } from '@/features/player/components/ShuffleButton';
import { usePlayer } from '@/features/player/hooks/use-player';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/shared/theme';
import { SortButton } from './components/SortButton';
import { TrackList } from './components/TrackList';
import { getSortOptions } from './sort.service';

type HomeScreenProps = {
  readonly isFocused?: boolean;
};

export function HomeScreen({ isFocused = true }: HomeScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { sortSelection, setSortSelection } = usePersistentSortSelection('online');
  const {
    available,
    activeSource,
    tracks,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    retry,
    loadMore,
    selectSource,
  } = useMusicSource(sortSelection);
  const downloads = useDownloads();
  const sortOptions = getSortOptions(activeSource);
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    hasNext,
    hasPrevious,
    isShuffled,
    seekTo,
    toggleCurrentTrack,
    toggleTrack,
    playNext,
    playPrevious,
    toggleShuffle,
  } = usePlayer(tracks, activeSource, isFocused);

  const downloadActions: TrackDownloadActions = {
    allowRemoveDownload: false,
    isDownloaded: downloads.isDownloaded,
    isDownloading: downloads.isDownloading,
    onDownload: downloads.download,
    onRemoveDownload: downloads.remove,
  };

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

  // Dropdown floats over the top; the list scrolls the full height beneath it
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
          onTrackPress={toggleTrack}
          downloadActions={downloadActions}
        />
      )}

      <LinearGradient
        pointerEvents="none"
        colors={[theme.background, `${theme.background}00`]}
        style={[styles.fade, { top: 0, height: contentPaddingTop }]}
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
          onPressPlayPause={toggleCurrentTrack}
          onPressNext={playNext}
          onPressPrevious={playPrevious}
          downloadAction={{
            isDownloaded: downloads.isDownloaded(currentTrack),
            isDownloading: downloads.isDownloading(currentTrack),
            onDownload: () => downloads.download(currentTrack),
          }}
        />
      ) : null}

      <View style={[styles.dropdownOverlay, { top: overlayTop }]} pointerEvents="box-none">
        {sortOptions.length > 0 ? (
          <SortButton options={sortOptions} onSelect={setSortSelection} style={styles.sortHost} />
        ) : null}
        <SourceDropdown activeSource={activeSource} available={available} onSelect={selectSource} />

        <ShuffleButton isShuffled={isShuffled} onPress={toggleShuffle} style={styles.shuffleHost} />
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
  dropdownOverlay: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    alignItems: 'center',
  },
  // Pinned to the right edge so the dropdown stays centred in the overlay.
  shuffleHost: {
    position: 'absolute',
    right: 0,
    height: TabBarHeight,
  },
  sortHost: {
    position: 'absolute',
    left: 0,
    height: TabBarHeight,
  },
});
