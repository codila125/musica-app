import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as playerHook from '@/features/player/hooks/use-player';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import type { Track } from '@/shared/types/track';
import * as browseService from './browse.service';

const TRACK: Track = { id: 'track-1', uri: 'https://jf/track-1', title: 'Carey', durationMs: 1 };

let toggledTrack: Track | undefined;
let registeredQueue: { tracks: readonly Track[]; sourceKey: unknown } | undefined;

const albumTracksSpy = spyOn(browseService, 'fetchAlbumTracks').mockImplementation(async () => [
  TRACK,
]);
const playerControlsSpy = spyOn(playerHook, 'usePlayerControls').mockImplementation(
  (tracks, sourceKey) => {
    registeredQueue = { tracks, sourceKey };
    return {
      currentTrack: null,
      isPlaying: false,
      queueTracks: [],
      hasNext: false,
      hasPrevious: false,
      playbackMode: 'normal',
      seekTo: () => {},
      toggleCurrentTrack: () => {},
      cyclePlaybackMode: () => {},
      toggleTrack: (track) => {
        toggledTrack = track;
      },
      playTrackNext: () => {},
      removeQueueTrack: () => {},
      reorderQueueTrack: () => {},
      playNext: () => {},
      playPrevious: () => {},
    };
  },
);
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

const { AlbumScreen } = await import('./AlbumScreen');

const ALBUM = { source: 'jellyfin', id: 'album-1', name: 'Blue' } as const;

beforeEach(() => {
  toggledTrack = undefined;
  registeredQueue = undefined;
});

afterAll(() => {
  albumTracksSpy.mockRestore();
  playerControlsSpy.mockRestore();
  collectionsSpy.mockRestore();
});

describe('AlbumScreen', () => {
  it('shows the album name and its tracks', async () => {
    // Given an album with one track

    // When the album screen opens
    render(<AlbumScreen album={ALBUM} onBack={() => {}} />);

    // Then the name and the track are shown
    expect(screen.getByText('Blue')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Carey')).toBeTruthy());
  });

  it('plays a pressed track from the album queue', async () => {
    // Given the album's tracks are listed
    render(<AlbumScreen album={ALBUM} onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText('Carey')).toBeTruthy());

    // When the track is pressed
    fireEvent.click(screen.getByText('Carey'));

    // Then it plays with the album as its own queue
    expect(toggledTrack?.id).toBe('track-1');
    expect(registeredQueue?.sourceKey).toBe('album:jellyfin:album-1');
  });

  it('goes back when the back button is pressed', () => {
    // Given the album screen
    let wentBack = false;
    render(
      <AlbumScreen
        album={ALBUM}
        onBack={() => {
          wentBack = true;
        }}
      />,
    );

    // When back is pressed
    fireEvent.click(screen.getByLabelText('Back'));

    // Then the screen asks to go back
    expect(wentBack).toBe(true);
  });

  it('explains when the album cannot be opened', () => {
    // Given route params that name no album

    // When the album screen opens
    render(<AlbumScreen album={null} onBack={() => {}} />);

    // Then it says the album is unavailable
    expect(screen.getByText('This album is unavailable.')).toBeTruthy();
  });
});
