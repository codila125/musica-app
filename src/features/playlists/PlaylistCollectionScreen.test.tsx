import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as downloadsHook from '@/features/offline/hooks/use-downloads';
import { PlayerDock } from '@/features/player/components/PlayerDock';
import { dockPlayer, getDockedPlayer } from '@/features/player/player-dock.store';
import { PlayerProvider } from '@/features/player/player-provider';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import { dismissNotice, getNotice } from '@/shared/overlays/notice.store';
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
const PLAYLIST: PlaylistCollectionRoute = {
  kind: 'playlist',
  source: 'jellyfin',
  playlistId: 'playlist-1',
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

afterEach(() => {
  dockPlayer(null);
  dismissNotice(getNotice()?.id ?? 0);
});

async function renderCollection(
  collection: PlaylistCollectionRoute | null,
  onBack: () => void = () => {},
): Promise<void> {
  await act(async () => {
    render(
      <PlayerProvider>
        <PlaylistCollectionScreen collection={collection} onBack={onBack} />
        <PlayerDock />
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
    const searchInput = screen.getByPlaceholderText('Search songs');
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

  it('names Favorites and offers a way back', async () => {
    // Given the Favorites collection
    const handleBack = mock();
    await renderCollection({ kind: 'favorites', source: 'jellyfin' }, handleBack);

    // When Back is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    // Then the page was titled and the way back is taken
    expect(screen.getByRole('heading', { name: 'Favorites' })).toBeTruthy();
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('names the playlist and says how to fill it when it is empty', async () => {
    // Given a playlist without songs

    // When it opens
    await renderCollection({ ...PLAYLIST, playlistName: 'Evening mix' });

    // Then its name, the hint and idle play buttons show
    expect(screen.getByRole('heading', { name: 'Evening mix' })).toBeTruthy();
    expect(screen.getByText('No songs yet')).toBeTruthy();
    expect(screen.getByText('Choose Add to playlist in any song’s menu.')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Play Evening mix' }).getAttribute('aria-disabled'),
    ).toBe('true');
  });

  it('says a playlist is gone when nothing was named', async () => {
    // Given a route that names no playlist
    const handleBack = mock();
    await renderCollection(null, handleBack);

    // When the way back is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Back to playlists' }));

    // Then the page explained and goes back
    expect(screen.getByText('This playlist is gone')).toBeTruthy();
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('says a playlist is gone when the server no longer lists it', async () => {
    // Given a server that has other playlists but not this one
    fetchPlaylistTracksSpy.mockRejectedValue(new Error('Server returned 404'));
    collectionsSpy.mockReturnValue(
      makeCollections({ playlists: [{ id: 'other', name: 'Other', trackCount: 1 }] }),
    );

    // When it opens
    await renderCollection({ ...PLAYLIST, source: 'subsonic' });

    // Then the page says so instead of offering to retry
    expect(await screen.findByText('This playlist is gone')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('loads the songs again after a failure', async () => {
    // Given a server that failed once
    fetchPlaylistTracksSpy.mockRejectedValueOnce(new Error('Network failed'));
    await renderCollection({ ...PLAYLIST, source: 'subsonic' });
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK]);

    // When Try again is pressed
    expect(screen.getByText('Can’t load this playlist')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    // Then the songs show
    expect(await screen.findByText('First Track')).toBeTruthy();
  });

  it('plays from the first song and then offers to pause', async () => {
    // Given a playlist with two songs
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK]);
    await renderCollection(PLAYLIST);
    await screen.findByText('First Track');

    // When Play is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Play Playlist' }));

    // Then the first song is the current one
    expect(getDockedPlayer()?.track.id).toBe('track-1');
    expect(getDockedPlayer()?.queueTracks?.map(({ id }) => id)).toEqual(['track-1', 'track-2']);
  });

  it('shuffles every song of a playlist, loaded or not', async () => {
    // Given a playlist whose whole list is longer than its first page
    fetchPlaylistTracksSpy.mockImplementation(async (_source, _id, page) =>
      page === undefined ? [FIRST_TRACK, SECOND_TRACK] : [FIRST_TRACK],
    );
    await renderCollection(PLAYLIST);
    await screen.findByText('First Track');

    // When Shuffle is pressed
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Shuffle Playlist' }));
    });

    // Then both songs are queued
    const queuedIds = getDockedPlayer()?.queueTracks?.map(({ id }) => id) ?? [];
    expect([...queuedIds].sort()).toEqual(['track-1', 'track-2']);
  });

  it('filters playlist tracks from the search control', async () => {
    // Given a playlist with two tracks
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK]);

    // When the user searches for the second track
    await renderCollection(PLAYLIST);
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());
    fireEvent.click(screen.getByTestId('search-button'));
    const searchInput = screen.getByPlaceholderText('Search songs');
    fireEvent.change(searchInput, { target: { value: 'second' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    // Then only the matching track remains visible
    await waitFor(() => expect(screen.queryByText('First Track') === null).toBe(true));
    expect(screen.getByLabelText('Actions for Second Track')).toBeTruthy();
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
    getDockedPlayer()?.onPressLike?.();

    // Then the collection hook adds that track to Favorites
    expect(favoriteChanges.latest()).toBe(true);
  });

  it('opens a playlist in its own order', async () => {
    // Given a playlist whose order is not alphabetical
    fetchPlaylistTracksSpy.mockResolvedValue([SECOND_TRACK, FIRST_TRACK]);

    // When it is opened
    await renderCollection(PLAYLIST);

    // Then its songs keep that order
    await waitFor(() =>
      expect(screen.getAllByText(/Track$/).map((item) => item.textContent)).toEqual([
        'Second Track',
        'First Track',
      ]),
    );
    expect(screen.getByLabelText('Sort songs, currently Playlist order')).toBeTruthy();
  });

  it('sorts playlist tracks from the sort sheet', async () => {
    // Given a playlist with tracks in alphabetical order
    fetchPlaylistTracksSpy.mockResolvedValue([FIRST_TRACK, SECOND_TRACK]);

    // When the user selects reverse title order
    await renderCollection(PLAYLIST);
    await waitFor(() => expect(screen.getByText('First Track')).toBeTruthy());
    fireEvent.click(screen.getByTestId('sort-button'));
    fireEvent.click(screen.getByLabelText('Z–A'));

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
      await renderCollection(PLAYLIST);
      await waitFor(() => expect(screen.getAllByText('First Track')).toHaveLength(2));
      expect(
        consoleErrorSpy.mock.calls.some(([message]) => String(message).includes('same key')),
      ).toBe(false);
    } finally {
      consoleErrorSpy.mockRestore();
    }
    const [firstEntryMenu] = screen.getAllByLabelText('Actions for First Track');
    if (!firstEntryMenu) throw new Error('Expected a menu button for the first entry');
    fireEvent.click(firstEntryMenu);
    fireEvent.click(screen.getByRole('button', { name: 'Remove from playlist' }));

    // Then only the selected occurrence is removed
    await waitFor(() => expect(screen.getAllByText('First Track')).toHaveLength(1));
    expect(removedEntryId).toBe('entry-1');
  });

  it('tells the listener when a song can’t be removed', async () => {
    // Given a server that refuses to change the playlist
    fetchPlaylistTracksSpy.mockResolvedValue([{ ...FIRST_TRACK, playlistEntryId: 'entry-1' }]);
    collectionsSpy.mockReturnValue(makeCollections({ removeTrack: async () => false }));
    await renderCollection(PLAYLIST);
    await screen.findByText('First Track');

    // When the song is removed
    fireEvent.click(screen.getByLabelText('Actions for First Track'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove from playlist' }));

    // Then a notice says so and the song stays
    await waitFor(() => expect(getNotice()?.title).toBe('Couldn’t remove this song'));
    expect(screen.getAllByText('First Track').length).toBeGreaterThan(0);
  });
});
