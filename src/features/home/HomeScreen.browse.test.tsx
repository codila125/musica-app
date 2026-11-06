import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as browseService from '@/features/library/browse.service';
import type { BrowseTarget } from '@/features/library/browse-target';
import * as libraryViewHook from '@/features/library/hooks/use-library-view';
import * as musicSourceHook from '@/features/library/hooks/use-music-source';
import { LibraryView } from '@/features/library/library-view';
import * as sortHook from '@/features/player/hooks/use-persistent-sort-selection';
import * as playerHook from '@/features/player/hooks/use-player';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import type { Track } from '@/shared/types/track';

const TRACK: Track = {
  id: 'track-1',
  uri: 'https://jf/track-1',
  title: 'Track One',
  durationMs: 1,
};

let currentView: LibraryView = LibraryView.Tracks;
let chosenView: LibraryView | undefined;

const musicSourceSpy = spyOn(musicSourceHook, 'useMusicSource').mockImplementation(() => ({
  activeSource: 'jellyfin',
  tracks: [TRACK],
  isLoading: false,
  isLoadingMore: false,
  hasMore: false,
  error: null,
  retry: () => {},
  loadMore: () => {},
}));
const libraryViewSpy = spyOn(libraryViewHook, 'useLibraryView').mockImplementation(() => ({
  view: currentView,
  views: [LibraryView.Tracks, LibraryView.Albums, LibraryView.Artists],
  setView: (view) => {
    chosenView = view;
  },
}));
const playerControlsSpy = spyOn(playerHook, 'usePlayerControls').mockImplementation(() => ({
  currentTrack: null,
  isPlaying: false,
  queueTracks: [],
  hasNext: false,
  hasPrevious: false,
  playbackMode: 'normal',
  seekTo: () => {},
  toggleCurrentTrack: () => {},
  cyclePlaybackMode: () => {},
  toggleTrack: () => {},
  playTrackNext: () => {},
  removeQueueTrack: () => {},
  reorderQueueTrack: () => {},
  playNext: () => {},
  playPrevious: () => {},
}));
const sortSpy = spyOn(sortHook, 'usePersistentSortSelection').mockImplementation(() => ({
  sortSelection: { sort: 'alphabetical', direction: 'ascending' },
  setSortSelection: () => {},
}));
const collectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections').mockImplementation(
  () => ({
    playlists: [],
    favoriteIds: [],
    isLoading: false,
    error: null,
    refresh: () => {},
    create: async () => true,
    deletePlaylist: async () => true,
    addTrack: async () => true,
    removeTrack: async () => true,
    setFavorite: async () => true,
  }),
);
const albumsSpy = spyOn(browseService, 'fetchAlbumsPage').mockImplementation(async () => [
  { id: 'album-1', name: 'Blue', artist: 'Joni Mitchell' },
]);
const artistsSpy = spyOn(browseService, 'fetchArtistsPage').mockImplementation(async () => [
  { id: 'artist-1', name: 'Nina Simone' },
]);

const { HomeScreen } = await import('./HomeScreen');

beforeEach(() => {
  currentView = LibraryView.Tracks;
  chosenView = undefined;
});

afterAll(() => {
  for (const spy of [
    musicSourceSpy,
    libraryViewSpy,
    playerControlsSpy,
    sortSpy,
    collectionsSpy,
    albumsSpy,
    artistsSpy,
  ]) {
    spy.mockRestore();
  }
});

describe('HomeScreen library views', () => {
  it('switches the view from the menu', () => {
    // Given Home listing tracks from Jellyfin
    render(<HomeScreen />);

    // When Albums is chosen in the menu
    fireEvent.click(screen.getByText('Albums'));

    // Then the albums view is requested
    expect(chosenView).toBe(LibraryView.Albums);
  });

  it('lists albums instead of tracks in the albums view', async () => {
    // Given the albums view is selected
    currentView = LibraryView.Albums;

    // When Home renders
    render(<HomeScreen />);

    // Then the album and its artist are listed and the tracks are not
    await waitFor(() => expect(screen.getByText('Blue')).toBeTruthy());
    expect(screen.getByText('Joni Mitchell')).toBeTruthy();
    expect(screen.queryByText('Track One')).toBeNull();
  });

  it('opens a pressed album', async () => {
    // Given the albums view is listing an album
    currentView = LibraryView.Albums;
    let opened: BrowseTarget | undefined;
    render(
      <HomeScreen
        onOpenAlbum={(target) => {
          opened = target;
        }}
      />,
    );
    await waitFor(() => expect(screen.getByText('Blue')).toBeTruthy());

    // When the album is pressed
    fireEvent.click(screen.getByText('Blue'));

    // Then that album opens from the active source
    expect(opened).toEqual({ source: 'jellyfin', id: 'album-1', name: 'Blue' });
  });

  it('opens a pressed artist', async () => {
    // Given the artists view is listing an artist
    currentView = LibraryView.Artists;
    let opened: BrowseTarget | undefined;
    render(
      <HomeScreen
        onOpenArtist={(target) => {
          opened = target;
        }}
      />,
    );
    await waitFor(() => expect(screen.getByText('Nina Simone')).toBeTruthy());

    // When the artist is pressed
    fireEvent.click(screen.getByText('Nina Simone'));

    // Then that artist opens from the active source
    expect(opened).toEqual({ source: 'jellyfin', id: 'artist-1', name: 'Nina Simone' });
  });

  it('hides the track sort options outside the tracks view', async () => {
    // Given the artists view is selected
    currentView = LibraryView.Artists;

    // When Home renders
    render(<HomeScreen />);
    await waitFor(() => expect(screen.getByText('Nina Simone')).toBeTruthy());

    // Then the menu offers views but no track sort
    expect(screen.getByText('Tracks')).toBeTruthy();
    expect(screen.queryByText('Title · A–Z')).toBeNull();
  });
});
