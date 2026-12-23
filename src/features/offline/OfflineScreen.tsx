import { type ReactElement, useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { TrackList } from '@/features/home/components/TrackList';
import { sortTracks } from '@/features/home/sort.service';
import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import { useRowPress } from '@/features/player/hooks/use-row-press';
import { usePlaylistCollections } from '@/features/playlists/hooks/use-playlist-collections';
import { setFavoriteWithNotice } from '@/features/playlists/set-favorite-with-notice';
import { IconButton } from '@/shared/components/IconButton';
import { ListMessage } from '@/shared/components/ListMessage';
import { MessagePage } from '@/shared/components/MessagePage';
import { Page } from '@/shared/components/Page';
import { TitleHeader } from '@/shared/components/PageHeader';
import { SearchHeader } from '@/shared/components/SearchHeader';
import { ShuffleButton } from '@/shared/components/ShuffleButton';
import { SortControl } from '@/shared/components/SortControl';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { useRandomQueue } from '@/shared/hooks/use-random-queue';
import { useSearch } from '@/shared/hooks/use-search';
import { PAGE_MARGIN } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { filterTracksByQuery } from '@/shared/utils/filter-tracks-by-query';
import { formatSongCount } from '@/shared/utils/format-song-count';
import { sampleRandom } from '@/shared/utils/sample-random';

import { useDownloads } from './hooks/use-downloads';
import type { TrackDownloadActions } from './offline.types';

type OfflineScreenProps = {
  readonly isFocused?: boolean;
  /** Goes to where songs can be found and downloaded. */
  readonly onBrowseSongs: () => void;
};

/** The songs saved on this phone. */
export function OfflineScreen({
  isFocused = true,
  onBrowseSongs,
}: OfflineScreenProps): ReactElement {
  const downloads = useDownloads();
  const { downloadedTracks } = downloads;
  const { activeSource } = useActiveMusicSource(isFocused);
  const collections = usePlaylistCollections(activeSource, isFocused, { includePlaylists: false });
  const search = useSearch(isFocused);
  const { sortSelection, setSortSelection } = usePersistentSortSelection('offline');
  const tracks = useMemo(
    () => sortTracks(filterTracksByQuery(downloadedTracks, search.query), sortSelection),
    [downloadedTracks, search.query, sortSelection],
  );
  const loadRandomTracks = useCallback(
    async (excludedId: string | null): Promise<readonly Track[]> =>
      sampleRandom(downloadedTracks, { count: downloadedTracks.length, excludedId }),
    [downloadedTracks],
  );
  const randomQueue = useRandomQueue('offline', loadRandomTracks);
  const controls = usePlayerControls(randomQueue.tracks ?? tracks, 'offline', {
    isFocused,
    isRandom: randomQueue.tracks !== null,
    isPassing: search.query.length > 0,
  });
  const { currentTrack, toggleTrack } = controls;
  const handlePressTrack = useRowPress(controls, randomQueue.clear);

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
  const isLiked = currentTrack !== null && collections.favoriteIds.includes(currentTrack.id);
  const player = currentTrack ? (
    <PlayerBarController
      isFocused={isFocused}
      sourceLabel="Offline"
      track={currentTrack}
      isPlaying={controls.isPlaying}
      isBuffering={controls.isBuffering}
      playbackFailure={controls.playbackFailure}
      hasNext={controls.hasNext}
      hasPrevious={controls.hasPrevious}
      isLiked={activeSource === null ? undefined : isLiked}
      playbackMode={controls.playbackMode}
      onSeek={controls.seekTo}
      onPressPlayPause={controls.toggleCurrentTrack}
      onPressNext={controls.playNext}
      onPressPrevious={controls.playPrevious}
      onPressLike={
        activeSource === null
          ? undefined
          : () => setFavoriteWithNotice(collections.setFavorite, currentTrack.id, !isLiked)
      }
      onPressPlaybackMode={controls.cyclePlaybackMode}
      queueTracks={controls.queueTracks}
      onSelectQueueTrack={controls.selectQueueTrack}
      onRemoveQueueTrack={controls.removeQueueTrack}
      onReorderQueueTrack={controls.reorderQueueTrack}
      downloadAction={{
        isDownloaded: downloads.isDownloaded(currentTrack),
        isDownloading: downloads.isDownloading(currentTrack),
        onDownload: () => downloads.download(currentTrack),
      }}
    />
  ) : null;

  if (downloadedTracks.length === 0) {
    return (
      <>
        <MessagePage
          mood="beginning"
          title="Nothing saved yet"
          message="Download songs to play them without a connection."
          action={{ label: 'Browse songs', onPress: onBrowseSongs }}
        />
        {player}
      </>
    );
  }

  return (
    <Page>
      {search.isSearching ? (
        <SearchHeader search={search} placeholder="Search songs" />
      ) : (
        <TitleHeader title="Offline">
          <IconButton
            testID="search-button"
            glyph="search"
            glyphSize={25}
            label="Search songs"
            onPress={search.open}
            style={styles.search}
          />
        </TitleHeader>
      )}
      <TrackList
        tracks={tracks}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={controls.isPlaying}
        searchQuery={search.query}
        isLoadingMore={false}
        hasMore={false}
        onTrackPress={handlePressTrack}
        onPlayNext={controls.playTrackNext}
        downloadActions={downloadActions}
        ListHeaderComponent={
          search.isSearching ? undefined : (
            <View style={styles.margins}>
              <Surface material="surface" style={styles.card}>
                <ThemedText type="name">
                  {formatSongCount(downloadedTracks.length)} downloaded
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.explanation}>
                  These play without a connection.
                </ThemedText>
              </Surface>
              <View style={styles.controls}>
                <SortControl selection={sortSelection} onSelect={setSortSelection} />
                <ShuffleButton
                  isLoading={randomQueue.isLoading}
                  onPress={() =>
                    randomQueue.start({
                      currentTrackId: currentTrack?.id ?? null,
                      play: toggleTrack,
                    })
                  }
                />
              </View>
            </View>
          )
        }
        ListEmptyComponent={
          <ListMessage title="No songs found" message="Check the spelling and try again." />
        }
      />
      {player}
    </Page>
  );
}

const styles = StyleSheet.create({
  /** Puts the icon above the three dots of the songs. */
  search: {
    marginRight: 4 - PAGE_MARGIN,
  },
  margins: {
    paddingHorizontal: PAGE_MARGIN,
  },
  card: {
    padding: 16,
    borderRadius: 20,
  },
  explanation: {
    marginTop: 2,
  },
  controls: {
    height: 56,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
