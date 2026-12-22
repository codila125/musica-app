import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { recordPlayerControls } from '@/features/player/hooks/player-controls.test-support';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import { makeCollections } from '@/features/playlists/playlist-collections.test-support';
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

const artistDetailSpy = spyOn(browseService, 'fetchArtistDetail').mockImplementation(
  async () => detail,
);
const artistsPageSpy = spyOn(browseService, 'fetchArtistsPage').mockImplementation(async () => []);
const playerControls = recordPlayerControls();
const { recorded } = playerControls;
const collectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections').mockImplementation(
  () => makeCollections(),
);

const { ArtistScreen } = await import('./ArtistScreen');

const ARTIST = { source: 'jellyfin', id: 'artist-1', name: 'Nina Simone' } as const;

function renderArtist(onOpenAlbum: (album: BrowseTarget) => void = () => {}): void {
  render(<ArtistScreen artist={ARTIST} onBack={() => {}} onOpenAlbum={onOpenAlbum} />);
}

beforeEach(() => {
  detail = { albums: [], tracks: [] };
  playerControls.reset();
});

afterAll(() => {
  artistDetailSpy.mockRestore();
  artistsPageSpy.mockRestore();
  playerControls.spy.mockRestore();
  collectionsSpy.mockRestore();
});

describe('ArtistScreen', () => {
  it('previews five songs and five albums under their headings', async () => {
    // Given an artist with seven albums and seven tracks
    detail = { albums: makeAlbums(7), tracks: makeTracks(7) };

    // When the artist screen opens
    renderArtist();

    // Then the first five of each are shown, each section offering to show all
    await waitFor(() => expect(screen.getByText('Album 4')).toBeTruthy());
    expect(screen.getByText('Albums')).toBeTruthy();
    expect(screen.getByText('Songs')).toBeTruthy();
    expect(screen.getByText('7 albums · 7 songs')).toBeTruthy();
    expect(screen.queryByText('Album 5')).toBeNull();
    expect(screen.getByText('Song 4')).toBeTruthy();
    expect(screen.queryByText('Song 5')).toBeNull();
    expect(screen.getAllByText('Show all')).toHaveLength(2);
  });

  it('shows every song after pressing Show all under songs', async () => {
    // Given an artist with three albums and seven tracks
    detail = { albums: makeAlbums(3), tracks: makeTracks(7) };
    renderArtist();
    await waitFor(() => expect(screen.getByText('Song 4')).toBeTruthy());

    // When Show all is pressed for the tracks
    fireEvent.click(screen.getByLabelText('Show all: Songs'));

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
    expect(recorded.toggledTrack?.id).toBe('track-0');
    expect(recorded.registeredQueue?.tracks).toHaveLength(7);
    expect(recorded.registeredQueue?.sourceKey).toBe('artist:jellyfin:artist-1');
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

  it('starts all of the artist’s songs from the play button', async () => {
    // Given an artist with seven songs
    detail = { albums: [], tracks: makeTracks(7) };
    renderArtist();
    await waitFor(() => expect(screen.getByText('Song 0')).toBeTruthy());

    // When play is pressed; the button wakes up just after the songs are shown
    await waitFor(() => {
      fireEvent.click(screen.getByLabelText('Play Nina Simone'));
      expect(recorded.toggledTrack).toBeDefined();
    });

    // Then the first song plays from a queue of all seven
    expect(recorded.toggledTrack?.id).toBe('track-0');
    expect(recorded.registeredQueue?.tracks).toHaveLength(7);
  });

  it('offers to try again when the artist fails to load', async () => {
    // Given a server that fails once
    const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});
    detail = { albums: [], tracks: makeTracks(1) };
    artistDetailSpy.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    renderArtist();
    await waitFor(() => expect(screen.getByText('Can’t load this artist')).toBeTruthy());

    // When the listener tries again
    fireEvent.click(screen.getByText('Try again'));

    // Then the artist is shown
    await waitFor(() => expect(screen.getByText('Song 0')).toBeTruthy());
    warnSpy.mockRestore();
  });

  it('says so when the artist has nothing to list', async () => {
    // Given an artist with no albums or tracks

    // When the artist screen opens
    renderArtist();

    // Then an empty message is shown
    await waitFor(() => expect(screen.getByText('Nothing here')).toBeTruthy());
  });

  it('explains when the artist cannot be opened', () => {
    // Given route params that name no artist

    // When the artist screen opens
    render(<ArtistScreen artist={null} onBack={() => {}} onOpenAlbum={() => {}} />);

    // Then it says so and leads back
    expect(screen.getByText('Can’t open this artist')).toBeTruthy();
    expect(screen.getByText('Go back')).toBeTruthy();
  });
});
