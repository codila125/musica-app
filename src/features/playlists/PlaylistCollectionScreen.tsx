import { type ReactElement, useCallback, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { TrackList } from '@/features/home/components/TrackList';
import { LibraryPlayerBar } from '@/features/library/components/LibraryPlayerBar';
import { ListLoadState } from '@/features/library/components/ListLoadState';
import { useLibraryTrackActions } from '@/features/library/hooks/use-library-track-actions';
import type { TrackMenuAction } from '@/features/offline/components/track-menu-entries';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import type { QueueSupply } from '@/features/player/hooks/use-queue-supply';
import { useRowPress } from '@/features/player/hooks/use-row-press';
import { IconButton } from '@/shared/components/IconButton';
import { ListMessage } from '@/shared/components/ListMessage';
import { LoadingRows } from '@/shared/components/LoadingRows';
import { MessagePage } from '@/shared/components/MessagePage';
import { Page } from '@/shared/components/Page';
import { BackHeader } from '@/shared/components/PageHeader';
import { SearchHeader } from '@/shared/components/SearchHeader';
import { SortControl } from '@/shared/components/SortControl';
import { ThemedText } from '@/shared/components/ThemedText';
import { useRandomQueue } from '@/shared/hooks/use-random-queue';
import { useSearch } from '@/shared/hooks/use-search';
import { showNotice } from '@/shared/overlays/notice.store';
import type { Track } from '@/shared/types/track';
import { formatSongCount } from '@/shared/utils/format-song-count';
import { sampleRandom } from '@/shared/utils/sample-random';

import { CollectionHero, HERO_OVERLAP } from './components/CollectionHero';
import { useCollectionTracks } from './hooks/use-collection-tracks';
import { useEntryRemoval } from './hooks/use-entry-removal';
import type { PlaylistCollectionRoute } from './playlist.types';

/** Narrower phones have no room for the song count beside the buttons. */
const COUNT_MIN_WIDTH = 400;

type PlaylistCollectionScreenProps = {
  readonly collection: PlaylistCollectionRoute | null;
  readonly isFocused?: boolean;
  readonly onBack: () => void;
};

/** The songs of Favorites or of one playlist. */
export function PlaylistCollectionScreen({
  collection,
  isFocused = true,
  onBack,
}: PlaylistCollectionScreenProps): ReactElement {
  const { width } = useWindowDimensions();
  const search = useSearch(isFocused);
  const [hasSelectedSort, setHasSelectedSort] = useState(false);
  const { sortSelection, setSortSelection } = usePersistentSortSelection('online');
  const source = collection?.source ?? null;
  const isFavorites = collection?.kind === 'favorites';
  const playlistId = collection?.kind === 'playlist' ? collection.playlistId : null;
  const songs = useCollectionTracks(collection, {
    isFocused,
    query: search.query,
    sortSelection,
    hasSelectedSort,
  });
  const { dropTrack, fetchAllTracks } = songs;
  const trackActions = useLibraryTrackActions(source, isFocused);
  const { collections, getTrackActions: getLibraryActions } = trackActions;
  const playlist = collections.playlists.find(({ id }) => id === playlistId);
  const loadRandomTracks = useCallback(
    async (excludedId: string | null): Promise<readonly Track[]> => {
      const tracks = await fetchAllTracks();
      return sampleRandom(tracks, { count: tracks.length, excludedId });
    },
    [fetchAllTracks],
  );
  const sourceKey =
    playlistId === null ? `favorites:${source ?? 'none'}` : `playlist:${source}:${playlistId}`;
  const randomQueue = useRandomQueue(sourceKey, loadRandomTracks);
  const supply = useMemo<QueueSupply>(
    () => ({
      loadMore: songs.hasMore ? songs.loadMore : null,
      drawRandom: songs.hasMore ? () => loadRandomTracks(null) : null,
    }),
    [loadRandomTracks, songs.hasMore, songs.loadMore],
  );
  const controls = usePlayerControls(randomQueue.tracks ?? songs.tracks, sourceKey, {
    isFocused,
    isRandom: randomQueue.tracks !== null,
    isPassing: search.query.length > 0 || songs.isLoading,
    hasMore: songs.hasMore,
    supply,
  });
  const { currentTrack, isPlaying, toggleCurrentTrack, toggleTrack } = controls;
  const isCurrentHere = songs.tracks.some(({ id }) => id === currentTrack?.id);
  const handlePressTrack = useRowPress(controls, randomQueue.clear);
  const handlePressPlay = (): void => {
    if (isCurrentHere) {
      toggleCurrentTrack();
      return;
    }
    const [firstTrack] = songs.tracks;
    if (firstTrack !== undefined) handlePressTrack(firstTrack);
  };

  const removeEntry = useEntryRemoval(source === 'subsonic');
  const removeTrack = useCallback(
    (track: Track): void => {
      const removeFromServer = (): Promise<boolean> => {
        if (playlistId === null) return collections.setFavorite(track.id, false);
        return track.playlistEntryId === undefined
          ? Promise.resolve(false)
          : removeEntry(track.playlistEntryId, (entryId) =>
              collections.removeTrack(playlistId, entryId),
            );
      };
      void removeFromServer().then((isRemoved) => {
        if (isRemoved) dropTrack(track);
        else showNotice({ glyph: 'error', title: 'Couldn’t remove this song' });
      });
    },
    [collections.removeTrack, collections.setFavorite, dropTrack, playlistId, removeEntry],
  );
  const removeActions = useMemo<readonly TrackMenuAction[]>(
    () => [
      {
        id: 'remove-from-collection',
        title: isFavorites ? 'Remove from Favorites' : 'Remove from playlist',
        glyph: isFavorites ? 'favorite' : 'playlist-remove',
        isDestructive: true,
        onPress: removeTrack,
      },
    ],
    [isFavorites, removeTrack],
  );
  const getTrackActions = useCallback(
    (track: Track): readonly TrackMenuAction[] => {
      if (isFavorites) return removeActions;
      const libraryActions = getLibraryActions(track);
      return track.playlistEntryId ? [...libraryActions, ...removeActions] : libraryActions;
    },
    [getLibraryActions, isFavorites, removeActions],
  );

  const title = isFavorites ? 'Favorites' : (playlist?.name ?? playlistTitle(collection));
  const player = (
    <LibraryPlayerBar
      controls={controls}
      trackActions={trackActions}
      isFocused={isFocused}
      sourceLabel={title}
    />
  );
  const isMissingFromServer =
    playlistId !== null &&
    songs.error !== null &&
    collections.playlists.length > 0 &&
    playlist === undefined;
  if (collection === null || isMissingFromServer) {
    return (
      <>
        <MessagePage
          mood="failure"
          title="This playlist is gone"
          message="It may have been deleted on your server."
          action={{ label: 'Back to playlists', onPress: onBack }}
        />
        {player}
      </>
    );
  }

  const isSearched = search.query.length > 0;
  const songCount = songs.hasMore ? playlist?.trackCount : songs.tracks.length;
  const hero = (
    <CollectionHero
      title={title}
      isFavorites={isFavorites}
      artworkUrl={songs.tracks.find((track) => track.artworkUrl)?.artworkUrl}
      isPlaying={isCurrentHere && isPlaying}
      isShuffling={randomQueue.isLoading}
      isDisabled={songs.tracks.length === 0}
      onPressShuffle={() =>
        randomQueue.start({ currentTrackId: currentTrack?.id ?? null, play: toggleTrack })
      }
      onPressPlay={handlePressPlay}
    >
      <SortControl
        selection={isFavorites || hasSelectedSort ? sortSelection : null}
        onSelect={(selection) => {
          setHasSelectedSort(true);
          setSortSelection(selection);
        }}
      />
      {songCount === undefined || songs.isLoading || width < COUNT_MIN_WIDTH ? null : (
        <ThemedText type="smallBold" themeColor="textSecondary" numberOfLines={1}>
          {formatSongCount(songCount)}
        </ThemedText>
      )}
    </CollectionHero>
  );

  return (
    <Page>
      {songs.error !== null ? null : search.isSearching ? (
        <SearchHeader search={search} placeholder="Search songs" />
      ) : (
        <View style={styles.header}>
          <BackHeader onBack={onBack}>
            <IconButton
              testID="search-button"
              glyph="search"
              glyphSize={25}
              label="Search songs"
              onPress={search.open}
            />
          </BackHeader>
        </View>
      )}
      <ListLoadState
        isLoading={false}
        error={songs.error}
        errorTitle={isFavorites ? 'Can’t load your Favorites' : 'Can’t load this playlist'}
        errorMessage={
          source === 'local' ? 'Something went wrong while reading your songs.' : undefined
        }
        errorHeader={<BackHeader onBack={onBack} />}
        onRetry={songs.retry}
      >
        <View style={search.isSearching ? styles.results : styles.songs}>
          <TrackList
            tracks={songs.tracks}
            isOneColumn
            currentTrackId={currentTrack?.id ?? null}
            isPlaying={isPlaying}
            searchQuery={search.query}
            isLoadingMore={songs.isLoadingMore}
            hasMore={songs.hasMore}
            onLoadMore={songs.loadMore}
            onTrackPress={handlePressTrack}
            onPlayNext={controls.playTrackNext}
            downloadActions={trackActions.downloadActions}
            playlistActions={isFavorites ? trackActions.playlistActions : undefined}
            getTrackActions={getTrackActions}
            ListHeaderComponent={search.isSearching ? undefined : hero}
            ListEmptyComponent={
              songs.isLoading || songs.isLoadingMore ? (
                <LoadingRows />
              ) : isSearched ? (
                <ListMessage title="No songs found" message="Check the spelling and try again." />
              ) : (
                <ListMessage
                  title="No songs yet"
                  message={`Choose ${isFavorites ? 'Add to Favorites' : 'Add to playlist'} in any song’s menu.`}
                />
              )
            }
          />
        </View>
      </ListLoadState>
      {player}
    </Page>
  );
}

function playlistTitle(collection: PlaylistCollectionRoute | null): string {
  return (collection?.kind === 'playlist' && collection.playlistName) || 'Playlist';
}

const styles = StyleSheet.create({
  /** Above the list, so its buttons stay in front of the record that rises beside them. */
  header: {
    zIndex: 1,
  },
  songs: {
    flex: 1,
    marginTop: -HERO_OVERLAP,
  },
  results: {
    flex: 1,
  },
});
