import { LinearGradient } from 'expo-linear-gradient';
import { type ReactElement, useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { BrowseRow } from '@/features/library/browse-rows';
import type { BrowseTarget } from '@/features/library/browse-target';
import { BrowseList } from '@/features/library/components/BrowseList';
import { LibraryPlayerBar } from '@/features/library/components/LibraryPlayerBar';
import { useLibraryBrowse } from '@/features/library/hooks/use-library-browse';
import { useLibraryTrackActions } from '@/features/library/hooks/use-library-track-actions';
import { useLibraryView } from '@/features/library/hooks/use-library-view';
import { useMusicSource } from '@/features/library/hooks/use-music-source';
import { LibraryView } from '@/features/library/library-view';
import { fetchRandomTracks, RANDOM_REFILL_SIZE } from '@/features/library/random-tracks.service';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import type { QueueSupply } from '@/features/player/hooks/use-queue-supply';
import { useRowPress } from '@/features/player/hooks/use-row-press';
import { Button } from '@/shared/components/Button';
import { Eclipse } from '@/shared/components/Eclipse';
import { ListMessage } from '@/shared/components/ListMessage';
import { LoadingRows } from '@/shared/components/LoadingRows';
import { MessagePage } from '@/shared/components/MessagePage';
import { Page } from '@/shared/components/Page';
import { ShuffleButton } from '@/shared/components/ShuffleButton';
import { SortControl } from '@/shared/components/SortControl';
import { firstPageShown } from '@/shared/first-page-shown';
import { useRandomQueue } from '@/shared/hooks/use-random-queue';
import { useSearch } from '@/shared/hooks/use-search';
import { useTheme } from '@/shared/hooks/use-theme';
import { useDock } from '@/shared/layout/dock';
import { PAGE_MARGIN } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

import { HomeHeader } from './components/HomeHeader';
import { TrackList } from './components/TrackList';
import { emptyLibraryMessage } from './empty-library-message';
import { canSortSongs } from './sort.service';

/** What a failed load says, for the phone's own songs and for a server's library. */
const FAILURES = {
  local: {
    title: 'Can’t load your songs',
    message: 'The music on this phone couldn’t be read.',
  },
  server: {
    title: 'Can’t load your library',
    message: 'Check that your server is on and this phone is connected.',
  },
} as const;
/** Height over which rows fade out below the header. */
const HEADER_FADE = 12;
const ECLIPSE_SIZE = 190;

type HomeScreenProps = {
  readonly isFocused?: boolean;
  readonly onOpenAlbum?: (target: BrowseTarget) => void;
  readonly onOpenArtist?: (target: BrowseTarget) => void;
  /** Opens the place where a music source is added. */
  readonly onOpenSettings: () => void;
};

export function HomeScreen({
  isFocused = true,
  onOpenAlbum,
  onOpenArtist,
  onOpenSettings,
}: HomeScreenProps): ReactElement {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const dock = useDock();
  const search = useSearch(isFocused);
  const { sortSelection, setSortSelection } = usePersistentSortSelection('online');
  const { activeSource, tracks, ...songs } = useMusicSource(sortSelection, isFocused, search.query);
  const hasSomethingToShow = tracks.length > 0 || songs.error !== null;
  useEffect(() => {
    if (hasSomethingToShow) firstPageShown.send();
  }, [hasSomethingToShow]);
  const { view, views, setView } = useLibraryView(activeSource);
  const { items: rows, ...browse } = useLibraryBrowse({
    source: activeSource,
    view,
    query: search.query,
  });
  const trackActions = useLibraryTrackActions(activeSource, isFocused);
  const loadRandomTracks = useCallback(
    (excludedTrackId: string | null): Promise<readonly Track[]> =>
      activeSource === null
        ? Promise.resolve([])
        : fetchRandomTracks(activeSource, excludedTrackId),
    [activeSource],
  );
  const randomQueue = useRandomQueue(activeSource, loadRandomTracks);
  // Songs stay registered in every view so a queue started from them keeps its next songs.
  const supply = useMemo<QueueSupply>(
    () => ({
      loadMore: songs.hasMore ? songs.loadMore : null,
      drawRandom:
        activeSource === null
          ? null
          : () => fetchRandomTracks(activeSource, null, RANDOM_REFILL_SIZE),
    }),
    [activeSource, songs.hasMore, songs.loadMore],
  );
  const controls = usePlayerControls(randomQueue.tracks ?? tracks, activeSource, {
    isFocused,
    isRandom: randomQueue.tracks !== null,
    isPassing: search.query.length > 0 || songs.isLoading,
    hasMore: songs.hasMore,
    supply,
  });
  const { currentTrack, toggleTrack } = controls;
  const handlePressTrack = useRowPress(controls, randomQueue.clear);
  const onOpenRow = view === LibraryView.Albums ? onOpenAlbum : onOpenArtist;
  const handlePressRow = useCallback(
    (row: BrowseRow): void => {
      if (activeSource === null || activeSource === 'local') return;
      onOpenRow?.({ source: activeSource, id: row.id, name: row.title });
    },
    [activeSource, onOpenRow],
  );

  if (activeSource === null) {
    return (
      <MessagePage
        mood="beginning"
        title="Bring your music"
        message="Play songs from this phone, or stream from your own Jellyfin or Subsonic server."
        action={{ label: 'Add music source', onPress: onOpenSettings }}
      />
    );
  }

  const isShowingSongs = view === LibraryView.Tracks;
  const { error, retry } = isShowingSongs ? songs : browse;
  const failure = FAILURES[activeSource === 'local' ? 'local' : 'server'];
  const header = <HomeHeader views={views} view={view} onSelectView={setView} search={search} />;
  const player = (
    <LibraryPlayerBar
      controls={controls}
      trackActions={trackActions}
      isFocused={isFocused}
      sourceLabel="Songs"
    />
  );

  if (error !== null && isShowingSongs && !search.isSearching) {
    return (
      <>
        <MessagePage {...failure} mood="failure" action={{ label: 'Try again', onPress: retry }} />
        {player}
      </>
    );
  }

  const emptyList = (
    <ListMessage {...emptyLibraryMessage({ view, views, isSearching: search.query.length > 0 })} />
  );
  const songActions = (
    <View style={styles.songActions}>
      {canSortSongs(activeSource) ? (
        <SortControl selection={sortSelection} onSelect={setSortSelection} />
      ) : (
        <View />
      )}
      <ShuffleButton
        isLoading={randomQueue.isLoading}
        onPress={() =>
          randomQueue.start({ currentTrackId: currentTrack?.id ?? null, play: toggleTrack })
        }
      />
    </View>
  );
  const list = isShowingSongs ? (
    <TrackList
      tracks={tracks}
      currentTrackId={currentTrack?.id ?? null}
      isPlaying={controls.isPlaying}
      searchQuery={search.query}
      isLoadingMore={songs.isLoadingMore}
      hasMore={songs.hasMore}
      onLoadMore={songs.loadMore}
      onTrackPress={handlePressTrack}
      onPlayNext={controls.playTrackNext}
      downloadActions={trackActions.downloadActions}
      playlistActions={trackActions.playlistActions}
      getTrackActions={trackActions.getTrackActions}
      ListHeaderComponent={search.isSearching ? undefined : songActions}
      ListEmptyComponent={songs.isLoading ? <LoadingRows /> : emptyList}
    />
  ) : (
    <BrowseList
      view={view}
      rows={rows}
      pageWidth={width - dock.left - dock.right}
      isLoading={browse.isLoading}
      isLoadingMore={browse.isLoadingMore}
      hasMore={browse.hasMore}
      onLoadMore={browse.loadMore}
      onPressRow={handlePressRow}
      searchQuery={search.query}
      ListEmptyComponent={emptyList}
    />
  );

  return (
    <Page>
      {header}
      <View style={styles.list}>
        {error === null ? (
          list
        ) : (
          // Keeps the header, so a view or search that keeps failing can still be left.
          <View style={styles.failure}>
            <ListMessage {...failure} />
            <Button
              label="Try again"
              variant="primary"
              onPress={retry}
              style={styles.failureAction}
            />
            {search.isSearching ? null : <Eclipse size={ECLIPSE_SIZE} />}
          </View>
        )}
        <LinearGradient
          pointerEvents="none"
          colors={[theme.background, `${theme.background}00`]}
          style={styles.fade}
        />
      </View>
      {player}
    </Page>
  );
}

const styles = StyleSheet.create({
  songActions: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PAGE_MARGIN,
  },
  list: {
    flex: 1,
  },
  failure: {
    alignItems: 'center',
  },
  /** Closes up the room the message keeps below itself. */
  failureAction: {
    marginTop: -24,
    marginBottom: 40,
  },
  fade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: HEADER_FADE,
  },
});
