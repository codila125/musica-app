import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as browseService from '@/features/library/browse.service';
import type { BrowseTarget } from '@/features/library/browse-target';
import * as libraryViewHook from '@/features/library/hooks/use-library-view';
import * as musicSourceHook from '@/features/library/hooks/use-music-source';
import { LibraryView } from '@/features/library/library-view';
import { makePlayerControls } from '@/features/player/hooks/player-controls.test-support';
import * as sortHook from '@/features/player/hooks/use-persistent-sort-selection';
import * as playerHook from '@/features/player/hooks/use-player';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import { makeCollections } from '@/features/playlists/playlist-collections.test-support';
import type { Track } from '@/shared/types/track';

const TRACK: Track = {
  id: 'track-1',
  uri: 'https://jf/track-1',
  title: 'Track One',
  durationMs: 1,
};

const NOTHING = (): void => {};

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
const playerControlsSpy = spyOn(playerHook, 'usePlayerControls').mockImplementation(() =>
  makePlayerControls(),
);
const sortSpy = spyOn(sortHook, 'usePersistentSortSelection').mockImplementation(() => ({
  sortSelection: { sort: 'alphabetical', direction: 'ascending' },
  setSortSelection: () => {},
}));
const collectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections').mockImplementation(
  () => makeCollections(),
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
  musicSourceSpy.mockRestore();
  libraryViewSpy.mockRestore();
  playerControlsSpy.mockRestore();
  sortSpy.mockRestore();
  collectionsSpy.mockRestore();
  albumsSpy.mockRestore();
  artistsSpy.mockRestore();
});

describe('HomeScreen library views', () => {
  it('switches the view from the title', () => {
    // Given Home listing tracks from Jellyfin
    render(<HomeScreen onOpenSettings={NOTHING} />);

    // When Albums is pressed in the title
    fireEvent.click(screen.getByText('Albums'));

    // Then the albums view is requested
    expect(chosenView).toBe(LibraryView.Albums);
  });

  it('lists albums instead of tracks in the albums view', async () => {
    // Given the albums view is selected
    currentView = LibraryView.Albums;

    // When Home renders
    render(<HomeScreen onOpenSettings={NOTHING} />);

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
        onOpenSettings={NOTHING}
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
        onOpenSettings={NOTHING}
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

  it('hides sort and shuffle outside the songs view', async () => {
    // Given the artists view is selected
    currentView = LibraryView.Artists;

    // When Home renders
    render(<HomeScreen onOpenSettings={NOTHING} />);
    await waitFor(() => expect(screen.getByText('Nina Simone')).toBeTruthy());

    // Then the other views are offered but not the song controls
    expect(screen.getByText('Songs')).toBeTruthy();
    expect(screen.queryByTestId('sort-button')).toBeNull();
    expect(screen.queryByText('Shuffle')).toBeNull();
  });

  it('marks the current view', () => {
    // Given the albums view is selected
    currentView = LibraryView.Albums;

    // When Home renders
    render(<HomeScreen onOpenSettings={NOTHING} />);

    // Then only Albums is announced as selected
    const selected = screen
      .getAllByRole('tab')
      .filter((view) => view.getAttribute('aria-selected') === 'true');
    expect(selected.map((view) => view.textContent)).toEqual(['Albums']);
  });

  it('keeps the way to the other views when one fails to load', async () => {
    // Given a server that can't list artists
    currentView = LibraryView.Artists;
    artistsSpy.mockImplementationOnce(async () => {
      throw new Error('Not supported');
    });

    // When Home renders
    render(<HomeScreen onOpenSettings={NOTHING} />);
    await waitFor(() => expect(screen.getByText('Can’t load your library')).toBeTruthy());
    fireEvent.click(screen.getByText('Songs'));

    // Then the songs can still be opened
    expect(chosenView).toBe(LibraryView.Tracks);
  });
});

describe('HomeScreen search', () => {
  async function searchFor(text: string): Promise<void> {
    fireEvent.click(screen.getByTestId('search-button'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    await waitFor(() => expect(musicSourceSpy.mock.lastCall?.[2]).toBe(text));
  }

  it('searches the songs once a word is submitted', async () => {
    // Given Home listing songs
    render(<HomeScreen onOpenSettings={NOTHING} />);

    // When a word is searched for
    await searchFor('one');

    // Then the matching part of a title is picked out and the title is gone
    expect(screen.getByText('One')).toBeTruthy();
    expect(screen.queryByTestId('search-button')).toBeNull();
  });

  it('keeps the word when another kind of result is chosen', async () => {
    // Given a search through songs
    const view = render(<HomeScreen onOpenSettings={NOTHING} />);
    await searchFor('blue');

    // When albums are chosen instead
    fireEvent.click(screen.getByText('Albums'));
    currentView = LibraryView.Albums;
    view.rerender(<HomeScreen onOpenSettings={NOTHING} />);

    // Then the albums are searched for the same word
    await waitFor(() => expect(albumsSpy.mock.lastCall?.[1].query).toBe('blue'));
    expect(chosenView).toBe(LibraryView.Albums);
  });

  it('says where else to look when nothing is found', async () => {
    // Given a server without matching artists
    currentView = LibraryView.Artists;
    artistsSpy.mockImplementation(async (_source, { query }) =>
      query ? [] : [{ id: 'artist-1', name: 'Nina Simone' }],
    );
    render(<HomeScreen onOpenSettings={NOTHING} />);

    // When a misspelt name is searched for
    await searchFor('ninna');

    // Then the empty result points to the other views
    await waitFor(() => expect(screen.getByText('No artists found')).toBeTruthy());
    expect(screen.getByText('Check the spelling, or look in Songs and Albums.')).toBeTruthy();
  });

  it('keeps the search bar when a search fails', async () => {
    // Given a server that fails on searches
    currentView = LibraryView.Artists;
    artistsSpy.mockImplementation(async (_source, { query }) => {
      if (query) throw new Error('Search failed');
      return [{ id: 'artist-1', name: 'Nina Simone' }];
    });
    render(<HomeScreen onOpenSettings={NOTHING} />);

    // When a name is searched for
    await searchFor('nina');

    // Then it can be tried again or changed
    await waitFor(() => expect(screen.getByText('Try again')).toBeTruthy());
    expect(screen.getByRole('textbox')).toBeTruthy();
  });

  it('forgets the search when it is cancelled', async () => {
    // Given a search through songs
    render(<HomeScreen onOpenSettings={NOTHING} />);
    await searchFor('one');

    // When it is cancelled
    fireEvent.click(screen.getByText('Cancel'));

    // Then every song is listed again under the title
    expect(musicSourceSpy.mock.lastCall?.[2]).toBe('');
    expect(screen.getByTestId('search-button')).toBeTruthy();
  });
});
