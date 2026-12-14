import { LinearGradient } from 'expo-linear-gradient';
import { type ReactElement, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BrowseTarget } from '@/features/library/browse-target';
import { LibraryBrowseView } from '@/features/library/components/LibraryBrowseView';
import { LibraryPlayerBar } from '@/features/library/components/LibraryPlayerBar';
import { ListLoadState } from '@/features/library/components/ListLoadState';
import { useLibraryTrackActions } from '@/features/library/hooks/use-library-track-actions';
import { useLibraryView } from '@/features/library/hooks/use-library-view';
import { useMusicSource } from '@/features/library/hooks/use-music-source';
import { LibraryView } from '@/features/library/library-view';
import { fetchRandomTracks } from '@/features/library/random-tracks.service';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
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
  readonly onOpenAlbum?: (target: BrowseTarget) => void;
  readonly onOpenArtist?: (target: BrowseTarget) => void;
};

export function HomeScreen({
  isFocused = true,
  onOpenAlbum,
  onOpenArtist,
}: HomeScreenProps): ReactElement {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const { sortSelection, setSortSelection } = usePersistentSortSelection('online');
  const { activeSource, tracks, isLoading, isLoadingMore, hasMore, error, retry, loadMore } =
    useMusicSource(sortSelection, isFocused, searchQuery);
  const library = useLibraryView(activeSource);
  const trackActions = useLibraryTrackActions(activeSource, isFocused);
  const sortOptions = library.view === LibraryView.Tracks ? getSortOptions(activeSource) : [];
  const loadRandomTracks = useCallback(
    (excludedTrackId: string | null): Promise<readonly Track[]> =>
      activeSource === null
        ? Promise.resolve([])
        : fetchRandomTracks(activeSource, excludedTrackId),
    [activeSource],
  );
  const randomQueue = useRandomQueue(activeSource, loadRandomTracks);
  // Tracks stay registered in every view so a queue started from them keeps its next tracks.
  const controls = usePlayerControls(randomQueue.tracks ?? tracks, activeSource, isFocused);
  const { currentTrack, toggleTrack, playTrackNext } = controls;
  const handlePressTrack = useCallback(
    (track: Track): void => {
      randomQueue.clear();
      toggleTrack(track);
    },
    [randomQueue.clear, toggleTrack],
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
      {library.view === LibraryView.Tracks || activeSource === 'local' ? (
        <ListLoadState
          isLoading={isLoading}
          error={error}
          contentPaddingTop={contentPaddingTop}
          onRetry={retry}
        >
          <TrackList
            tracks={tracks}
            currentTrackId={currentTrack?.id ?? null}
            isLoadingMore={isLoadingMore}
            hasMore={hasMore}
            contentPaddingTop={contentPaddingTop}
            onLoadMore={loadMore}
            onTrackPress={handlePressTrack}
            onPlayNext={playTrackNext}
            downloadActions={trackActions.downloadActions}
            getTrackActions={trackActions.getTrackActions}
          />
        </ListLoadState>
      ) : (
        <LibraryBrowseView
          view={library.view}
          source={activeSource}
          query={searchQuery}
          contentPaddingTop={contentPaddingTop}
          onOpenAlbum={onOpenAlbum}
          onOpenArtist={onOpenArtist}
        />
      )}

      <LinearGradient
        pointerEvents="none"
        colors={[theme.background, `${theme.background}00`]}
        style={[styles.fade, { top: 0, height: contentPaddingTop }]}
      />
      <LibraryPlayerBar controls={controls} trackActions={trackActions} />

      <View style={[styles.controlsOverlay, { top: overlayTop }]} pointerEvents="box-none">
        <RandomButton
          isLoading={randomQueue.isLoading}
          onPress={() =>
            randomQueue.start({ currentTrackId: currentTrack?.id ?? null, play: toggleTrack })
          }
          style={styles.randomHost}
        />
        {sortOptions.length > 0 || library.views.length > 0 ? (
          <SortButton
            options={sortOptions}
            selection={sortSelection}
            dateLabel="Date added"
            onSelect={setSortSelection}
            viewMenu={
              library.views.length > 0
                ? { views: library.views, selection: library.view, onSelect: library.setView }
                : undefined
            }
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
