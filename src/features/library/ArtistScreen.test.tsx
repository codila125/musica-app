import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as playerHook from '@/features/player/hooks/use-player';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import type { AlbumSummary, ArtistDetail } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';
import * as browseService from './browse.service';
import type { BrowseTarget } from './browse-target';

function makeTracks(count: number): readonly Track[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `track-${index}`,
    uri: `https://jf/track-${index}`,
    title: `Song ${index}`,
    durationMs: 1,
  }));
}

function makeAlbums(count: number): readonly AlbumSummary[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `album-${index}`,
    name: `Album ${index}`,
  }));
}

let detail: ArtistDetail = { albums: [], tracks: [] };
let toggledTrack: Track | undefined;
let registeredQueue: { tracks: readonly Track[]; sourceKey: unknown } | undefined;

const artistDetailSpy = spyOn(browseService, 'fetchArtistDetail').mockImplementation(
  async () => detail,
);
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

const { ArtistScreen } = await import('./ArtistScreen');

const ARTIST = { source: 'jellyfin', id: 'artist-1', name: 'Nina Simone' } as const;

function renderArtist(onOpenAlbum: (album: BrowseTarget) => void = () => {}): void {
  render(<ArtistScreen artist={ARTIST} onBack={() => {}} onOpenAlbum={onOpenAlbum} />);
}

beforeEach(() => {
  detail = { albums: [], tracks: [] };
  toggledTrack = undefined;
  registeredQueue = undefined;
});

afterAll(() => {
  artistDetailSpy.mockRestore();
  playerControlsSpy.mockRestore();
  collectionsSpy.mockRestore();
});

describe('ArtistScreen', () => {
  it('previews five albums and five tracks under their headings', async () => {
    // Given an artist with seven albums and seven tracks
    detail = { albums: makeAlbums(7), tracks: makeTracks(7) };

    // When the artist screen opens
    renderArtist();

    // Then the first five of each are shown, each section offering to show all
    await waitFor(() => expect(screen.getByText('Album 4')).toBeTruthy());
    expect(screen.getByText('Albums')).toBeTruthy();
    expect(screen.getByText('Tracks')).toBeTruthy();
    expect(screen.queryByText('Album 5')).toBeNull();
    expect(screen.getByText('Song 4')).toBeTruthy();
    expect(screen.queryByText('Song 5')).toBeNull();
    expect(screen.getAllByText('Show all')).toHaveLength(2);
  });

  it('shows every track after pressing Show all under tracks', async () => {
    // Given an artist with three albums and seven tracks
    detail = { albums: makeAlbums(3), tracks: makeTracks(7) };
    renderArtist();
    await waitFor(() => expect(screen.getByText('Song 4')).toBeTruthy());

    // When Show all is pressed for the tracks
    fireEvent.click(screen.getByText('Show all'));

    // Then the remaining tracks appear and the button goes away
    expect(screen.getByText('Song 6')).toBeTruthy();
    expect(screen.queryByText('Show all')).toBeNull();
  });

  it('plays a track with all of the artist tracks as the queue', async () => {
    // Given an artist with seven tracks
    detail = { albums: [], tracks: makeTracks(7) };
    renderArtist();
    await waitFor(() => expect(screen.getByText('Song 0')).toBeTruthy());

    // When the first track is pressed
    fireEvent.click(screen.getByText('Song 0'));

    // Then it plays from a queue of every artist track, hidden ones included
    expect(toggledTrack?.id).toBe('track-0');
    expect(registeredQueue?.tracks).toHaveLength(7);
    expect(registeredQueue?.sourceKey).toBe('artist:jellyfin:artist-1');
  });

  it('opens a pressed album from the same source', async () => {
    // Given the artist's albums are listed
    detail = { albums: makeAlbums(1), tracks: [] };
    let opened: BrowseTarget | undefined;
    renderArtist((target) => {
      opened = target;
    });
    await waitFor(() => expect(screen.getByText('Album 0')).toBeTruthy());

    // When the album is pressed
    fireEvent.click(screen.getByText('Album 0'));

    // Then that album opens
    expect(opened).toEqual({ source: 'jellyfin', id: 'album-0', name: 'Album 0' });
  });

  it('says so when the artist has nothing to list', async () => {
    // Given an artist with no albums or tracks

    // When the artist screen opens
    renderArtist();

    // Then an empty message is shown
    await waitFor(() => expect(screen.getByText('No albums or tracks found')).toBeTruthy());
  });

  it('explains when the artist cannot be opened', () => {
    // Given route params that name no artist

    // When the artist screen opens
    render(<ArtistScreen artist={null} onBack={() => {}} onOpenAlbum={() => {}} />);

    // Then it says the artist is unavailable
    expect(screen.getByText('This artist is unavailable.')).toBeTruthy();
  });
});
