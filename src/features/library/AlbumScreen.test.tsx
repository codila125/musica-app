import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { recordPlayerControls } from '@/features/player/hooks/player-controls.test-support';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import { makeCollections } from '@/features/playlists/playlist-collections.test-support';
import type { Track } from '@/shared/types/track';
import * as browseService from './browse.service';
import type { BrowseTarget } from './browse-target';

const TRACK: Track = { id: 'track-1', uri: 'https://jf/track-1', title: 'Carey', durationMs: 1 };

const albumTracksSpy = spyOn(browseService, 'fetchAlbumTracks').mockImplementation(async () => [
  TRACK,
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
    await renderAlbum(null);

    // Then it says the album is unavailable
    expect(screen.getByText('This album is unavailable.')).toBeTruthy();
  });
});
