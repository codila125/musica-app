import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SortButton } from '@/features/home/components/SortButton';
import { TrackList } from '@/features/home/components/TrackList';
import { getOfflineSortOptions, getSortOptions, sortTracks } from '@/features/home/sort.service';
import { toTracks } from '@/features/library/library.service';
import type { TrackMenuAction } from '@/features/offline/components/TrackActionMenu';
import { useDownloads } from '@/features/offline/hooks/use-downloads';
import type { TrackDownloadAction, TrackDownloadActions } from '@/features/offline/offline.types';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import { usePersistentSortSelection } from '@/features/player/hooks/use-persistent-sort-selection';
import { usePlayerControls } from '@/features/player/hooks/use-player';
import { getLocalFavoriteIds } from '@/features/playlists/device-collections.store';
import { fetchAudioAssetsByIds } from '@/lib/media-library';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { TrackSearch } from '@/shared/components/TrackSearch';
import { ControlButtonSize, Spacing, TabBarHeight } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { filterTracksByQuery } from '@/shared/utils/filter-tracks-by-query';
import { useFavoriteTrackPages } from './hooks/use-favorite-track-pages';
import { usePlaylistCollections } from './hooks/use-playlist-collections';
import type { PlaylistCollectionRoute } from './playlist.types';
import { fetchFavoriteTracks, fetchPlaylistTracks } from './remote-playlists.service';
import { setFavoriteWithAlert } from './set-favorite-with-alert';

const COLLECTION_HEADER_HEIGHT = ControlButtonSize;
const COLLECTION_SORT_OPTIONS = getOfflineSortOptions();
const JELLYFIN_SORT_OPTIONS = getSortOptions('jellyfin');
const NO_TRACK_ACTIONS: readonly TrackMenuAction[] = [];

type PlaylistCollectionScreenProps = {
  readonly collection: PlaylistCollectionRoute | null;
  readonly isFocused?: boolean;
  readonly onBack: () => void;
};

function loadErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load this collection.';
}

export function PlaylistCollectionScreen({
  collection,
  isFocused = true,
  onBack,
}: PlaylistCollectionScreenProps): ReactElement {
  const insets = useSafeAreaInsets();
  const downloads = useDownloads();
  const [tracks, setTracks] = useState<readonly Track[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [hasSelectedSort, setHasSelectedSort] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { sortSelection, setSortSelection } = usePersistentSortSelection('online');
  const loadTokenRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const source = collection?.source ?? null;
  const kind = collection?.kind ?? null;
  const playlistId = collection?.kind === 'playlist' ? collection.playlistId : null;
  const isPagedJellyfinFavorites = kind === 'favorites' && source === 'jellyfin';
  const isPagedJellyfinPlaylist = kind === 'playlist' && source === 'jellyfin';
  const isPagedCollection = isPagedJellyfinFavorites || isPagedJellyfinPlaylist;
  const collections = usePlaylistCollections(source, isFocused, { includePlaylists: false });
  const favoritePages = useFavoriteTrackPages({
    isFocused: isFocused && isPagedCollection,
    playlistId: isPagedJellyfinPlaylist && playlistId !== null ? playlistId : undefined,
    query: searchQuery,
    sortSelection,
  });
  const sourceKey =
    collection?.kind === 'playlist'
      ? `playlist:${collection.source}:${collection.playlistId}`
      : `favorites:${source ?? 'none'}`;
  const visibleTracks = useMemo(
    () =>
      isPagedJellyfinFavorites
        ? favoritePages.tracks
        : sortTracks(
            filterTracksByQuery(
              isPagedJellyfinPlaylist ? favoritePages.tracks : tracks,
              searchQuery,
            ),
            sortSelection,
          ),
    [
      favoritePages.tracks,
      isPagedJellyfinFavorites,
      isPagedJellyfinPlaylist,
      searchQuery,
      sortSelection,
      tracks,
    ],
  );
  const overlayTop = insets.top + Spacing.two;
  const contentPaddingTop = overlayTop + COLLECTION_HEADER_HEIGHT + Spacing.four;
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    playbackFailure,
    queueTracks,
    playbackMode,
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
    cyclePlaybackMode,
  } = usePlayerControls(visibleTracks, sourceKey, isFocused);

  const loadTracks = useCallback((): void => {
    if (!isFocused || isPagedCollection) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const loadToken = ++loadTokenRef.current;
    setTracks([]);
    setError(null);
    setIsLoading(false);
    if (kind === null) {
      setError('This playlist is unavailable.');
      return;
    }

    setIsLoading(true);
    void (async () => {
      try {
        let nextTracks: readonly Track[];
        if (kind === 'favorites' && source === 'local') {
          nextTracks = toTracks(await fetchAudioAssetsByIds(getLocalFavoriteIds()));
        } else if (kind === 'favorites' && source === 'subsonic') {
          nextTracks = await fetchFavoriteTracks(source, controller.signal);
        } else if (
          kind === 'playlist' &&
          playlistId !== null &&
          (source === 'jellyfin' || source === 'subsonic')
        ) {
          nextTracks = await fetchPlaylistTracks(source, playlistId, {
            offset: 0,
            limit: 50,
            signal: controller.signal,
          });
        } else {
          throw new Error('This playlist is unavailable.');
        }
        if (loadTokenRef.current === loadToken) setTracks(nextTracks);
      } catch (loadError) {
        if (loadTokenRef.current === loadToken) setError(loadErrorMessage(loadError));
      } finally {
        if (loadTokenRef.current === loadToken) setIsLoading(false);
      }
    })();
  }, [isFocused, isPagedCollection, kind, playlistId, source]);

  useEffect(() => {
    loadTracks();
    return () => {
      controllerRef.current?.abort();
      loadTokenRef.current += 1;
    };
  }, [loadTracks]);

  // Playlist endpoints cannot sort or search; finish loading only when the user requests either.
  useEffect(() => {
    if (
      !favoritePages.isLoadingMore &&
      !favoritePages.error &&
      isPagedJellyfinPlaylist &&
      (searchQuery.trim() || hasSelectedSort) &&
      favoritePages.hasMore
    )
      favoritePages.loadMore();
  }, [
    favoritePages.error,
    favoritePages.hasMore,
    favoritePages.isLoadingMore,
    favoritePages.loadMore,
    hasSelectedSort,
    isPagedJellyfinPlaylist,
    searchQuery,
  ]);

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

  const removeTrack = useCallback(
    (track: Track): void => {
      const entryId = kind === 'playlist' ? track.playlistEntryId : undefined;
      const remove = async (): Promise<void> => {
        let removed = false;
        if (kind === 'favorites' && source !== null) {
          removed = await collections.setFavorite(track.id, false);
        } else if (kind === 'playlist' && playlistId && track.playlistEntryId) {
          removed = await collections.removeTrack(playlistId, track.playlistEntryId);
        }
        if (removed) {
          if (isPagedCollection) {
            favoritePages.removeTrack(entryId ?? track.id);
          } else {
            setTracks((current) =>
              current.filter((currentTrack) =>
                entryId !== undefined
                  ? currentTrack.playlistEntryId !== entryId
                  : currentTrack.id !== track.id,
              ),
            );
          }
        } else {
          Alert.alert('Playlists', 'Could not remove this song.');
        }
      };
      void remove();
    },
    [
      collections.removeTrack,
      collections.setFavorite,
      favoritePages.removeTrack,
      isPagedCollection,
      kind,
      playlistId,
      source,
    ],
  );

  const removeTrackActions = useMemo<readonly TrackMenuAction[]>(
    () => [
      kind === 'favorites'
        ? {
            id: 'remove-favorite',
            title: 'Remove from Favorites',
            isDestructive: true,
            onPress: removeTrack,
          }
        : {
            id: 'remove-playlist-track',
            title: 'Remove from Playlist',
            isDestructive: true,
            onPress: removeTrack,
          },
    ],
    [kind, removeTrack],
  );
  const getTrackActions = useCallback(
    (track: Track): readonly TrackMenuAction[] =>
      kind === 'favorites' || (kind === 'playlist' && track.playlistEntryId)
        ? removeTrackActions
        : NO_TRACK_ACTIONS,
    [kind, removeTrackActions],
  );

  const currentTrackDownloadAction: TrackDownloadAction | undefined =
    currentTrack && source !== null
      ? {
          isDownloaded: downloads.isDownloaded(currentTrack),
          isDownloading: downloads.isDownloading(currentTrack),
          onDownload: () => downloads.download(currentTrack),
        }
      : undefined;
  const collectionError = isPagedCollection ? favoritePages.error : error;
  const collectionLoading = isPagedCollection ? favoritePages.isLoading : isLoading;

  return (
    <ThemedView style={styles.container}>
      {collectionLoading ? (
        <ActivityIndicator style={{ marginTop: contentPaddingTop }} />
      ) : collectionError ? (
        <View style={[styles.errorState, { paddingTop: contentPaddingTop }]}>
          <ThemedText type="small" themeColor="textSecondary">
            {collectionError}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            onPress={isPagedCollection ? favoritePages.retry : loadTracks}
          >
            <ThemedText type="smallBold">Try again</ThemedText>
          </Pressable>
        </View>
      ) : (
        <TrackList
          tracks={visibleTracks}
          currentTrackId={currentTrack?.id ?? null}
          isLoadingMore={isPagedCollection && favoritePages.isLoadingMore}
          hasMore={isPagedCollection && favoritePages.hasMore}
          contentPaddingTop={contentPaddingTop}
          onLoadMore={isPagedCollection ? favoritePages.loadMore : undefined}
          onTrackPress={toggleTrack}
          onPlayNext={playTrackNext}
          downloadActions={downloadActions}
          getTrackActions={getTrackActions}
        />
      )}

      <View style={[styles.header, { top: overlayTop }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Playlists"
          onPress={onBack}
          style={styles.backButton}
        >
          <ThemedText type="subtitle" style={styles.backArrow}>
            ‹
          </ThemedText>
        </Pressable>
        <TrackSearch onSubmit={setSearchQuery} />
        <SortButton
          options={isPagedJellyfinFavorites ? JELLYFIN_SORT_OPTIONS : COLLECTION_SORT_OPTIONS}
          selection={sortSelection}
          dateLabel={isPagedJellyfinFavorites ? 'Added' : 'Downloaded'}
          onSelect={(selection) => {
            setHasSelectedSort(true);
            setSortSelection(selection);
          }}
        />
      </View>

      {currentTrack ? (
        <PlayerBarController
          track={currentTrack}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          playbackFailure={playbackFailure}
          hasNext={hasNext}
          hasPrevious={hasPrevious}
          isLiked={source === null ? undefined : collections.favoriteIds.includes(currentTrack.id)}
          playbackMode={playbackMode}
          onSeek={seekTo}
          onPressPlayPause={toggleCurrentTrack}
          onPressNext={playNext}
          onPressPrevious={playPrevious}
          onPressLike={
            source === null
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
          downloadAction={currentTrackDownloadAction}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    minHeight: COLLECTION_HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  backButton: {
    width: TabBarHeight,
    height: TabBarHeight,
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 38,
    lineHeight: 44,
  },
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
});
