import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as downloadsHook from '@/features/offline/hooks/use-downloads';
import { PlayerProvider } from '@/features/player/player-provider';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';
import * as playlistCollectionsHook from './hooks/use-playlist-collections';
import type { PlaylistCollectionRoute } from './playlist.types';
import { makeCollections } from './playlist-collections.test-support';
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
  collectionsSpy.mockImplementation(() => makeCollections());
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

async function renderCollection(collection: PlaylistCollectionRoute): Promise<void> {
  await act(async () => {
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen collection={collection} onBack={() => {}} />
      </PlayerProvider>,
    );
  });
}

function recordFavoriteChanges(): { readonly latest: () => boolean | undefined } {
  let latestIsFavorite: boolean | undefined;
  collectionsSpy.mockImplementation(() =>
    makeCollections({
      setFavorite: async (_trackId, isFavorite) => {
        latestIsFavorite = isFavorite;
        return true;
      },
    }),
  );
  return { latest: () => latestIsFavorite };
}

describe('PlaylistCollectionScreen', () => {
  it('searches Jellyfin favorites on the server and keeps the returned page order', async () => {
    // Given Jellyfin favorites return in server-sorted order
    fetchFavoriteTracksPageSpy.mockResolvedValue([SECOND_TRACK, FIRST_TRACK]);

    // When the user opens Favorites and searches for the second track
    await renderCollection({ kind: 'favorites', source: 'jellyfin' });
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

  it('hides the Favorites heading while keeping the back button', async () => {
    // Given the Favorites collection

    // When the collection opens
    await renderCollection({
      kind: 'favorites',
      source: 'jellyfin',
    });

    // Then the title is removed and navigation remains available
    expect(screen.queryByText('Favorites')).toBeNull();
    expect(screen.getByLabelText('Back to Playlists')).toBeTruthy();
    expect(screen.getByTestId('sort-button')).toBeTruthy();
  });

  it('aligns the collection controls with the Home and Offline controls', async () => {
    // Given an open collection
    await renderCollection({ kind: 'favorites', source: 'jellyfin' });

    // When the collection header is laid out
    const header = screen.getByLabelText('Back to Playlists').parentElement;

    // Then it starts at the same safe-area offset as the Home and Offline controls
    expect(header).toBeTruthy();
    expect(getComputedStyle(header ?? document.body).top).toBe('8px');
  });

  it('hides the selected playlist name from the page header', async () => {
    // Given a selected playlist with a route title

    // When that playlist opens
    await renderCollection({
      kind: 'playlist',
      source: 'jellyfin',
      playlistId: 'playlist-1',
      playlistName: 'Evening mix',
    });

    // Then its title is absent while the track list remains available
    expect(screen.queryByText('Evening mix')).toBeNull();
    expect(screen.getByLabelText('Back to Playlists')).toBeTruthy();
    expect(screen.getByTestId('sort-button')).toBeTruthy();
  });

  it('filters playlist tracks from the search control', async () => {
    // Given a playlist with two tracks
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK]);

    // When the user searches for the second track
    await renderCollection({ kind: 'playlist', source: 'jellyfin', playlistId: 'playlist-1' });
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
    const favoriteChanges = recordFavoriteChanges();
    fetchFavoriteTracksPageSpy.mockResolvedValue([FIRST_TRACK]);

    // When the user removes it from Favorites
    await renderCollection({ kind: 'favorites', source: 'jellyfin' });
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Actions for First Track'));
    // The removal resolves through promises; flushing them inside act makes the result
    // deterministic instead of racing waitFor's timeout.
    await act(async () => {
      fireEvent.click(screen.getByText('Remove from Favorites'));
    });

    // Then the collection and favorite state both update
    expect(screen.queryByText('First Track')).toBeNull();
    expect(favoriteChanges.latest()).toBe(false);
  });

  it('keeps unrelated favorite rows from rendering again when the playing track changes', async () => {
    // Given three favorites and stable collection actions
    const thirdTrack: Track = { ...FIRST_TRACK, id: 'track-3', title: 'Third Track' };
    const collectionsState = makeCollections();
    collectionsSpy.mockImplementation(() => collectionsState);
    const downloadsState = makeDownloadsState();
    downloadsSpy.mockImplementation(() => downloadsState);
    fetchFavoriteTracksPageSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK, thirdTrack]);
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    await renderCollection({ kind: 'favorites', source: 'jellyfin' });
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
    const favoriteChanges = recordFavoriteChanges();
    fetchFavoriteTracksPageSpy.mockResolvedValue([FIRST_TRACK]);
    await renderCollection({ kind: 'favorites', source: 'jellyfin' });
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());

    // When the track is played and liked in the player
    fireEvent.click(screen.getByText('First Track'));
    fireEvent.click(await screen.findByLabelText('Like track'));

    // Then the collection hook adds that track to Favorites
    expect(favoriteChanges.latest()).toBe(true);
  });

  it('sorts playlist tracks from the top-right sort menu', async () => {
    // Given a playlist with tracks in alphabetical order
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK]);

    // When the user selects reverse title order
    await renderCollection({ kind: 'playlist', source: 'jellyfin', playlistId: 'playlist-1' });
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
      makeCollections({
        removeTrack: async (_playlistId, entryId) => {
          removedEntryId = entryId;
          return true;
        },
      }),
    );

    // When the first occurrence is removed
    const consoleErrorSpy = spyOn(console, 'error').mockImplementation(() => {});
    try {
      await renderCollection({ kind: 'playlist', source: 'jellyfin', playlistId: 'playlist-1' });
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
