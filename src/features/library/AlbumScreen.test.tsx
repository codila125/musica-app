import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { recordPlayerControls } from '@/features/player/hooks/player-controls.test-support';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import { makeCollections } from '@/features/playlists/playlist-collections.test-support';
import * as windowLayout from '@/shared/layout/use-window-layout';
import { windowLayoutFor } from '@/shared/layout/window-layout';
import type { Track } from '@/shared/types/track';
import * as browseService from './browse.service';
import type { BrowseTarget } from './browse-target';

const TRACK: Track = { id: 'track-1', uri: 'https://jf/track-1', title: 'Carey', durationMs: 1 };

const albumTracksSpy = spyOn(browseService, 'fetchAlbumTracks').mockImplementation(async () => [
  TRACK,
]);
const albumsPageSpy = spyOn(browseService, 'fetchAlbumsPage').mockImplementation(async () => [
  { id: 'album-1', name: 'Blue', artist: 'Joni Mitchell', year: 1971 },
]);
const playerControls = recordPlayerControls();
const { recorded } = playerControls;
const collectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections').mockImplementation(
  () => makeCollections(),
);

const { AlbumScreen } = await import('./AlbumScreen');

const ALBUM = { source: 'jellyfin', id: 'album-1', name: 'Blue' } as const;

beforeEach(() => {
  playerControls.reset();
});

afterAll(() => {
  albumTracksSpy.mockRestore();
  albumsPageSpy.mockRestore();
  playerControls.spy.mockRestore();
  collectionsSpy.mockRestore();
});

async function renderAlbum(
  album: BrowseTarget | null,
  onBack: () => void = () => {},
): Promise<void> {
  await act(async () => {
    render(<AlbumScreen album={album} onBack={onBack} />);
  });
}

describe('AlbumScreen', () => {
  it('shows the album name and its tracks', async () => {
    // Given an album with one track

    // When the album screen opens
    await renderAlbum(ALBUM);

    // Then the name and the track are shown
    expect(screen.getByText('Blue')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Carey')).toBeTruthy());
  });

  it('names the artist, year and number of songs', async () => {
    // Given an album the server lists with its artist and year

    // When the album screen opens
    await renderAlbum(ALBUM);

    // Then they stand under the title
    await waitFor(() => expect(screen.getByText('Joni Mitchell · 1971 · 1 song')).toBeTruthy());
  });

  it('starts the album from its play button', async () => {
    // Given the album's tracks are listed
    await renderAlbum(ALBUM);
    await waitFor(() => expect(screen.getByText('Carey')).toBeTruthy());

    // When play is pressed
    fireEvent.click(screen.getByLabelText('Play Blue'));

    // Then its first track plays
    expect(recorded.toggledTrack?.id).toBe('track-1');
  });

  it('starts the album shuffled', async () => {
    // Given the album's tracks are listed
    await renderAlbum(ALBUM);
    await waitFor(() => expect(screen.getByText('Carey')).toBeTruthy());

    // When shuffle is pressed
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Shuffle Blue'));
    });

    // Then one of its tracks plays
    expect(recorded.toggledTrack?.id).toBe('track-1');
  });

  it('shows the title over the shape of a list while it loads', async () => {
    // Given a server that has not answered yet
    albumTracksSpy.mockImplementationOnce(() => new Promise(() => {}));

    // When the album screen opens
    await renderAlbum(ALBUM);

    // Then the name is there, nothing can be played and the songs are on their way
    expect(screen.getByText('Blue')).toBeTruthy();
    expect(screen.getByLabelText('Play Blue').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByLabelText('Loading')).toBeTruthy();
  });

  it('says so when the album has no songs', async () => {
    // Given an empty album
    albumTracksSpy.mockImplementationOnce(async () => []);

    // When the album screen opens
    await renderAlbum(ALBUM);

    // Then a message takes the place of the songs
    await waitFor(() => expect(screen.getByText('No songs here')).toBeTruthy());
  });

  it('offers to try again when the album fails to load', async () => {
    // Given a server that fails once
    const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});
    albumTracksSpy.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    await renderAlbum(ALBUM);
    await waitFor(() => expect(screen.getByText('Can’t load this album')).toBeTruthy());
    expect(screen.getByLabelText('Back')).toBeTruthy();

    // When the listener tries again
    await act(async () => {
      fireEvent.click(screen.getByText('Try again'));
    });

    // Then the album is shown
    await waitFor(() => expect(screen.getByText('Carey')).toBeTruthy());
    warnSpy.mockRestore();
  });

  it('plays a pressed track from the album queue', async () => {
    // Given the album's tracks are listed
    await renderAlbum(ALBUM);
    await waitFor(() => expect(screen.getByText('Carey')).toBeTruthy());

    // When the track is pressed
    fireEvent.click(screen.getByText('Carey'));

    // Then it plays with the album as its own queue
    expect(recorded.toggledTrack?.id).toBe('track-1');
    expect(recorded.registeredQueue?.sourceKey).toBe('album:jellyfin:album-1');
  });

  it('names its play button on wide screens', async () => {
    // Given a foldable
    const layoutSpy = spyOn(windowLayout, 'useWindowLayout').mockReturnValue(
      windowLayoutFor({ width: 720 }),
    );

    // When the album screen opens
    await renderAlbum(ALBUM);

    // Then the button says what it does
    expect(screen.getByText('Play')).toBeTruthy();
    layoutSpy.mockRestore();
  });

  it('goes back when the back button is pressed', async () => {
    // Given the album screen
    let wentBack = false;
    await renderAlbum(ALBUM, () => {
      wentBack = true;
    });

    // When back is pressed
    fireEvent.click(screen.getByLabelText('Back'));

    // Then the screen asks to go back
    expect(wentBack).toBe(true);
  });

  it('explains when the album cannot be opened', async () => {
    // Given route params that name no album

    // When the album screen opens
    const handleBack = mock();
    await renderAlbum(null, handleBack);

    // Then it says so and leads back
    expect(screen.getByText('Can’t open this album')).toBeTruthy();
    fireEvent.click(screen.getByText('Go back'));
    expect(handleBack).toHaveBeenCalledTimes(1);
  });
});
