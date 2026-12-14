import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as downloadsHook from '@/features/offline/hooks/use-downloads';
import { PlayerProvider } from '@/features/player/player-provider';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';
import * as playlistCollectionsHook from './hooks/use-playlist-collections';
import * as remotePlaylistsService from './remote-playlists.service';

const FIRST_TRACK: Track = {
  id: 'track-1',
  uri: 'file:///track-1.mp3',
  title: 'First Track',
  durationMs: 60_000,
};
const SECOND_TRACK: Track = {
  id: 'track-2',
  uri: 'https://example.com/track-2.mp3',
  title: 'Second Track',
  durationMs: 90_000,
};
const DOWNLOADED_TRACKS: readonly Track[] = [FIRST_TRACK];

type CollectionsState = ReturnType<typeof playlistCollectionsHook.usePlaylistCollections>;

function makeCollectionsState(overrides: Partial<CollectionsState> = {}): CollectionsState {
  return {
    playlists: [],
    favoriteIds: [],
    isLoading: false,
    error: null,
    refresh: () => {},
    create: async () => false,
    deletePlaylist: async () => false,
    addTrack: async () => false,
    removeTrack: async () => true,
    setFavorite: async () => true,
    ...overrides,
  };
}

type DownloadsState = ReturnType<typeof downloadsHook.useDownloads>;

function makeDownloadsState(): DownloadsState {
  return {
    downloadedTracks: DOWNLOADED_TRACKS,
    isDownloaded: () => true,
    isDownloading: () => false,
    download: () => {},
    remove: () => {},
  };
}

const downloadsSpy = spyOn(downloadsHook, 'useDownloads');
const collectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections');
const fetchPlaylistTracksSpy = spyOn(remotePlaylistsService, 'fetchPlaylistTracks');
const fetchFavoriteTracksSpy = spyOn(remotePlaylistsService, 'fetchFavoriteTracks');
const fetchFavoriteTracksPageSpy = spyOn(remotePlaylistsService, 'fetchFavoriteTracksPage');
const { PlaylistCollectionScreen } = await import('./PlaylistCollectionScreen');

beforeEach(() => {
  downloadsSpy.mockImplementation(makeDownloadsState);
  collectionsSpy.mockImplementation(() => makeCollectionsState());
  fetchPlaylistTracksSpy.mockImplementation(async () => []);
  fetchFavoriteTracksSpy.mockImplementation(async () => []);
  fetchFavoriteTracksPageSpy.mockImplementation(async () => []);
});

afterAll(() => {
  downloadsSpy.mockRestore();
  collectionsSpy.mockRestore();
  fetchPlaylistTracksSpy.mockRestore();
  fetchFavoriteTracksSpy.mockRestore();
  fetchFavoriteTracksPageSpy.mockRestore();
});

describe('PlaylistCollectionScreen', () => {
  it('searches Jellyfin favorites on the server and keeps the returned page order', async () => {
    // Given Jellyfin favorites return in server-sorted order
    fetchFavoriteTracksPageSpy.mockResolvedValue([SECOND_TRACK, FIRST_TRACK]);

    // When the user opens Favorites and searches for the second track
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{ kind: 'favorites', source: 'jellyfin' }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );
    await waitFor(() => expect(fetchFavoriteTracksPageSpy).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('search-button'));
    const searchInput = screen.getByPlaceholderText('Search tracks');
    fireEvent.change(searchInput, { target: { value: 'second' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    // Then the search is sent with a fresh page request and Jellyfin's order is preserved
    await waitFor(() =>
      expect(fetchFavoriteTracksPageSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 0, query: 'second' }),
      ),
    );
    await waitFor(() => {
      expect(screen.getAllByText(/Track$/).map((item) => item.textContent)).toEqual([
        'Second Track',
        'First Track',
      ]);
    });
  });

  it('hides the Favorites heading while keeping the back button', () => {
    // Given the Favorites collection

    // When the collection opens
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{
            kind: 'favorites',
            source: 'jellyfin',
          }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );

    // Then the title is removed and navigation remains available
    expect(screen.queryByText('Favorites')).toBeNull();
    expect(screen.getByLabelText('Back to Playlists')).toBeTruthy();
    expect(screen.getByTestId('sort-button')).toBeTruthy();
  });

  it('aligns the collection controls with the Home and Offline controls', () => {
    // Given an open collection
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{ kind: 'favorites', source: 'jellyfin' }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );

    // When the collection header is laid out
    const header = screen.getByLabelText('Back to Playlists').parentElement;

    // Then it starts at the same safe-area offset as the Home and Offline controls
    expect(header).toBeTruthy();
    expect(getComputedStyle(header ?? document.body).top).toBe('8px');
  });

  it('hides the selected playlist name from the page header', () => {
    // Given a selected playlist with a route title

    // When that playlist opens
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{
            kind: 'playlist',
            source: 'jellyfin',
            playlistId: 'playlist-1',
            playlistName: 'Evening mix',
          }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );

    // Then its title is absent while the track list remains available
    expect(screen.queryByText('Evening mix')).toBeNull();
    expect(screen.getByLabelText('Back to Playlists')).toBeTruthy();
    expect(screen.getByTestId('sort-button')).toBeTruthy();
  });

  it('filters playlist tracks from the search control', async () => {
    // Given a playlist with two tracks
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK]);

    // When the user searches for the second track
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{ kind: 'playlist', source: 'jellyfin', playlistId: 'playlist-1' }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());
    fireEvent.click(screen.getByTestId('search-button'));
    const searchInput = screen.getByPlaceholderText('Search tracks');
    fireEvent.change(searchInput, { target: { value: 'second' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    // Then only the matching track remains visible
    await waitFor(() => expect(screen.queryByText('First Track')).toBeNull());
    expect(screen.getByText('Second Track')).toBeTruthy();
  });

  it('removes a favorite from its track action menu', async () => {
    // Given a favorite track
    let isFavoriteAfterAction: boolean | undefined;
    fetchFavoriteTracksPageSpy.mockResolvedValue([FIRST_TRACK]);
    collectionsSpy.mockImplementation(() =>
      makeCollectionsState({
        setFavorite: async (_trackId, isFavorite) => {
          isFavoriteAfterAction = isFavorite;
          return true;
        },
      }),
    );

    // When the user removes it from Favorites
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{ kind: 'favorites', source: 'jellyfin' }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Actions for First Track'));
    // The removal resolves through promises; flushing them inside act makes the result
    // deterministic instead of racing waitFor's timeout.
    await act(async () => {
      fireEvent.click(screen.getByText('Remove from Favorites'));
    });

    // Then the collection and favorite state both update
    expect(screen.queryByText('First Track')).toBeNull();
    expect(isFavoriteAfterAction).toBe(false);
  });

  it('keeps unrelated favorite rows from rendering again when the playing track changes', async () => {
    // Given three favorites and stable collection actions
    const thirdTrack: Track = { ...FIRST_TRACK, id: 'track-3', title: 'Third Track' };
    const collectionsState = makeCollectionsState();
    collectionsSpy.mockImplementation(() => collectionsState);
    const downloadsState = makeDownloadsState();
    downloadsSpy.mockImplementation(() => downloadsState);
    fetchFavoriteTracksPageSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK, thirdTrack]);
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{ kind: 'favorites', source: 'jellyfin' }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );
    await waitFor(() => expect(screen.getByText('Third Track')).toBeTruthy());
    fireEvent.click(screen.getByText('First Track'));
    const thirdRowRenders = (): number =>
      artworkSpy.mock.calls.filter(([props]) => props.track.id === thirdTrack.id).length;
    const rendersBeforeSwitch = thirdRowRenders();

    // When playback switches to the second favorite
    fireEvent.click(screen.getByText('Second Track'));

    // Then the third row does not render again
    try {
      expect(thirdRowRenders()).toBe(rendersBeforeSwitch);
    } finally {
      artworkSpy.mockRestore();
    }
  });

  it('adds the playing track to favorites from the player heart', async () => {
    // Given a favorite track that is not marked in the player collections state
    let isFavoriteAfterAction: boolean | undefined;
    fetchFavoriteTracksPageSpy.mockResolvedValue([FIRST_TRACK]);
    collectionsSpy.mockImplementation(() =>
      makeCollectionsState({
        setFavorite: async (_trackId, isFavorite) => {
          isFavoriteAfterAction = isFavorite;
          return true;
        },
      }),
    );
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{ kind: 'favorites', source: 'jellyfin' }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());

    // When the track is played and liked in the player
    fireEvent.click(screen.getByText('First Track'));
    fireEvent.click(await screen.findByLabelText('Like track'));

    // Then the collection hook adds that track to Favorites
    expect(isFavoriteAfterAction).toBe(true);
  });

  it('sorts playlist tracks from the top-right sort menu', async () => {
    // Given a playlist with tracks in alphabetical order
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK]);

    // When the user selects reverse title order
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen
          collection={{ kind: 'playlist', source: 'jellyfin', playlistId: 'playlist-1' }}
          onBack={() => {}}
        />
      </PlayerProvider>,
    );
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());
    fireEvent.click(screen.getByText('Title · Z–A'));

    // Then the playlist follows the selected sort direction
    await waitFor(() => {
      expect(screen.getAllByText(/Track$/).map((item) => item.textContent)).toEqual([
        'Second Track',
        'First Track',
      ]);
    });
  });

  it('keeps duplicate playlist entries when one occurrence is removed', async () => {
    // Given two entries for the same song in a server playlist
    const firstEntry = { ...FIRST_TRACK, playlistEntryId: 'entry-1' };
    const secondEntry = { ...FIRST_TRACK, playlistEntryId: 'entry-2' };
    let removedEntryId = '';
    fetchPlaylistTracksSpy.mockResolvedValue([firstEntry, secondEntry]);
    collectionsSpy.mockImplementation(() =>
      makeCollectionsState({
        removeTrack: async (_playlistId, entryId) => {
          removedEntryId = entryId;
          return true;
        },
      }),
    );

    // When the first occurrence is removed
    const consoleErrorSpy = spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <PlayerProvider>
          <PlaylistCollectionScreen
            collection={{ kind: 'playlist', source: 'jellyfin', playlistId: 'playlist-1' }}
            onBack={() => {}}
          />
        </PlayerProvider>,
      );
      await waitFor(() => expect(screen.getAllByText('First Track')).toHaveLength(2));
      expect(
        consoleErrorSpy.mock.calls.some(([message]) => String(message).includes('same key')),
      ).toBe(false);
    } finally {
      consoleErrorSpy.mockRestore();
    }
    const firstEntryMenu = screen.getAllByTestId('track-actions-track-1')[0];
    if (!firstEntryMenu) throw new Error('Expected a track actions menu for the first entry');
    fireEvent.click(within(firstEntryMenu).getByLabelText('Actions for First Track'));
    fireEvent.click(within(firstEntryMenu).getByText('Remove from Playlist'));

    // Then only the selected occurrence is removed
    await waitFor(() => expect(screen.getAllByText('First Track')).toHaveLength(1));
    expect(removedEntryId).toBe('entry-1');
  });
});
