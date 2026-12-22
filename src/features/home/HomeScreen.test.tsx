import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';

import * as musicSourceHook from '@/features/library/hooks/use-music-source';
import * as randomTracksService from '@/features/library/random-tracks.service';
import { makePlayerControls } from '@/features/player/hooks/player-controls.test-support';
import * as sortHook from '@/features/player/hooks/use-persistent-sort-selection';
import * as playerHook from '@/features/player/hooks/use-player';
import { dockPlayer, getDockedPlayer } from '@/features/player/player-dock.store';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import { makeCollections } from '@/features/playlists/playlist-collections.test-support';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';

type MusicSourceState = {
  readonly available: readonly ['local'] | readonly ['jellyfin'];
  readonly activeSource: 'local' | 'jellyfin' | null;
  readonly tracks: readonly Track[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  readonly loadMore: () => void;
  readonly selectSource: () => void;
};

type SortState = {
  readonly sortSelection: SortSelection;
  readonly setSortSelection: (selection: SortSelection) => void;
};

type PlayerState = ReturnType<typeof makePlayerControls> & {
  readonly currentTime: number;
  readonly duration: number;
};

let musicSourceState: MusicSourceState;
let playerState: PlayerState;
let sortState: SortState;
let playlistCollectionsState: ReturnType<typeof makeCollections>;

const musicSourceSpy = spyOn(musicSourceHook, 'useMusicSource');
const playerControlsSpy = spyOn(playerHook, 'usePlayerControls');
const playerProgressSpy = spyOn(playerHook, 'usePlayerProgress');
const sortSpy = spyOn(sortHook, 'usePersistentSortSelection');
const playlistCollectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections');
const randomTracksSpy = spyOn(randomTracksService, 'fetchRandomTracks');

const { HomeScreen } = await import('./HomeScreen');

function makeHome(onOpenSettings: () => void = () => {}): ReactElement {
  return <HomeScreen onOpenSettings={onOpenSettings} />;
}

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 60_000,
};

const RANDOM_TRACK: Track = { ...TRACK, id: 'track-9', title: 'Random Track' };

beforeEach(() => {
  musicSourceState = {
    available: ['local'],
    activeSource: null,
    tracks: [],
    isLoading: false,
    isLoadingMore: false,
    hasMore: false,
    error: null,
    retry: () => {},
    loadMore: () => {},
    selectSource: () => {},
  };
  playerState = { ...makePlayerControls(), currentTime: 0, duration: 0 };
  sortState = {
    sortSelection: { sort: 'alphabetical', direction: 'ascending' },
    setSortSelection: () => {},
  };
  playlistCollectionsState = makeCollections();
  musicSourceSpy.mockImplementation(() => musicSourceState);
  playerControlsSpy.mockImplementation(() => playerState);
  playerProgressSpy.mockImplementation(() => ({
    currentTime: playerState.currentTime,
    duration: playerState.duration,
  }));
  sortSpy.mockImplementation(() => sortState);
  playlistCollectionsSpy.mockImplementation(() => playlistCollectionsState);
});

afterEach(() => dockPlayer(null));

afterAll(() => {
  musicSourceSpy.mockRestore();
  playerControlsSpy.mockRestore();
  playerProgressSpy.mockRestore();
  sortSpy.mockRestore();
  playlistCollectionsSpy.mockRestore();
  randomTracksSpy.mockRestore();
});

describe('HomeScreen', () => {
  it('rerenders only rows affected when the current track changes', () => {
    // Given visible Jellyfin tracks with favorite and playlist menu actions
    const secondTrack = { ...TRACK, id: 'track-2', title: 'Track Two' };
    const thirdTrack = { ...TRACK, id: 'track-3', title: 'Track Three' };
    musicSourceState = {
      ...musicSourceState,
      activeSource: 'jellyfin',
      tracks: [TRACK, secondTrack, thirdTrack],
    };
    playerState = { ...playerState, currentTrack: TRACK };
    playlistCollectionsState = {
      ...playlistCollectionsState,
      playlists: [{ id: 'playlist-1', name: 'Road trip', trackCount: 0 }],
    };
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    const view = render(makeHome());
    const initialRenderCount = artworkSpy.mock.calls.length;

    // When playback moves to the second track
    playerState = { ...playerState, currentTrack: secondTrack };
    view.rerender(makeHome());

    // Then only the previous and current rows render again
    try {
      expect(artworkSpy.mock.calls.length - initialRenderCount).toBe(2);
    } finally {
      artworkSpy.mockRestore();
    }
  });

  it('offers removal for a track already in Favorites', () => {
    // Given a loaded track that appears in the Favorites ids
    musicSourceState = { ...musicSourceState, activeSource: 'jellyfin', tracks: [TRACK] };
    playlistCollectionsState = { ...playlistCollectionsState, favoriteIds: [TRACK.id] };

    // When the track actions are opened
    render(makeHome());
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then the action removes the existing favorite
    expect(screen.getByText('Remove from Favorites')).toBeTruthy();
  });

  it('adds the current track to favorites from the player heart', () => {
    // Given a playing track that is not in Favorites
    let favoritedTrackId = '';
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    playerState = { ...playerState, currentTrack: TRACK };
    playlistCollectionsState = {
      ...playlistCollectionsState,
      setFavorite: async (trackId, isFavorite) => {
        if (isFavorite) favoritedTrackId = trackId;
        return true;
      },
    };
    render(makeHome());

    // When the player's heart is pressed
    getDockedPlayer()?.onPressLike?.();

    // Then the current track is added to Favorites
    expect(favoritedTrackId).toBe(TRACK.id);
  });

  it('does not rerender the track list for playback progress updates', () => {
    // Given a loaded source with one visible track
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    const view = render(makeHome());
    const initialArtworkRenderCount = artworkSpy.mock.calls.length;

    // When playback progress changes without changing the track list
    playerState = { ...playerState, currentTime: 1 };
    view.rerender(makeHome());

    // Then the visible track row does not render again
    try {
      expect(artworkSpy.mock.calls.length).toBe(initialArtworkRenderCount);
    } finally {
      artworkSpy.mockRestore();
    }
  });

  it('adds a track to a playlist from the selected source', () => {
    // Given a Jellyfin library with a server playlist
    let addedPlaylistId = '';
    let addedTrackId = '';
    musicSourceState = {
      ...musicSourceState,
      activeSource: 'jellyfin',
      tracks: [TRACK],
    };
    playlistCollectionsState = {
      ...playlistCollectionsState,
      playlists: [{ id: 'playlist-1', name: 'Road trip', trackCount: 0 }],
      addTrack: async (playlistId, trackId) => {
        addedPlaylistId = playlistId;
        addedTrackId = trackId;
        return true;
      },
    };

    // When its track is added from the track action menu
    render(makeHome());
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Add to playlist'));
    fireEvent.click(screen.getByText('Road trip'));

    // Then the selected server playlist receives that track
    expect({ playlistId: addedPlaylistId, trackId: addedTrackId }).toEqual({
      playlistId: 'playlist-1',
      trackId: TRACK.id,
    });
  });

  it('leads to Settings when there is no music source', () => {
    // Given no local permission and no remote connections (test stubs)
    let openCount = 0;
    render(makeHome(() => (openCount += 1)));

    // When a source is asked for
    fireEvent.click(screen.getByText('Add music source'));

    // Then Settings opens
    expect(screen.getByText('Bring your music')).toBeTruthy();
    expect(openCount).toBe(1);
  });

  it('shows the loading indicator while a source is loading', () => {
    // Given a source whose first page is still loading
    musicSourceState = { ...musicSourceState, activeSource: 'local', isLoading: true };

    // When the home screen renders
    render(makeHome());

    // Then loading is visible
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('hands its playback controls to the player', () => {
    // Given a loaded source with a current track
    let toggleCount = 0;
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    playerState = {
      ...playerState,
      currentTrack: TRACK,
      toggleCurrentTrack: () => {
        toggleCount += 1;
      },
    };
    render(makeHome());

    // When play is pressed on the player
    getDockedPlayer()?.onPressPlayPause();

    // Then the current track is toggled
    expect(getDockedPlayer()?.track).toEqual(TRACK);
    expect(toggleCount).toBe(1);
  });

  it('hides download actions for local music', () => {
    // Given local tracks with a current track playing
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    playerState = { ...playerState, currentTrack: { ...TRACK, id: 'current-track' } };

    // When the home screen renders
    render(makeHome());
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then neither the track menu nor the player offers a download
    expect(screen.queryByText('Download')).toBeNull();
    expect(getDockedPlayer()?.downloadAction).toBeUndefined();
  });

  it('keeps download actions for remote music', () => {
    // Given remote tracks with a current track playing
    musicSourceState = {
      ...musicSourceState,
      available: ['jellyfin'],
      activeSource: 'jellyfin',
      tracks: [TRACK],
    };
    playerState = { ...playerState, currentTrack: { ...TRACK, id: 'current-track' } };

    // When the home screen renders
    render(makeHome());
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then both download actions remain available
    expect(screen.getByText('Download')).toBeTruthy();
    expect(getDockedPlayer()?.downloadAction).toBeDefined();
  });

  it('offers no search through albums for music on the phone', () => {
    // Given songs from the phone, which carry no albums or artists
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    render(makeHome());

    // When the search opens
    fireEvent.click(screen.getByTestId('search-button'));

    // Then the search bar takes the title's place without any views to choose
    expect(screen.getByPlaceholderText('Search songs')).toBeTruthy();
    expect(screen.queryByText('Albums')).toBeNull();
  });

  it('offers no sort when the source cannot sort', () => {
    // Given songs from the phone
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };

    // When the home screen renders
    render(makeHome());

    // Then only Shuffle sits above the songs
    expect(screen.queryByTestId('sort-button')).toBeNull();
    expect(screen.getByText('Shuffle')).toBeTruthy();
  });

  it('does not render source selection on Home', () => {
    // Given a loaded music source
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };

    // When the Home screen renders
    render(makeHome());

    // Then source selection is kept in Settings
    expect(screen.queryByTestId('source-dropdown')).toBeNull();
  });

  it('uses the persisted online sort selection', () => {
    // Given a loaded Jellyfin source and a persistent sort handler
    let selectedSort: SortSelection | undefined;
    musicSourceState = { ...musicSourceState, available: ['jellyfin'], activeSource: 'jellyfin' };
    sortState = {
      ...sortState,
      setSortSelection: (selection) => {
        selectedSort = selection;
      },
    };

    // When the user selects descending date order
    render(makeHome());
    fireEvent.click(screen.getByTestId('sort-button'));
    fireEvent.click(screen.getByLabelText('Newest'));

    // Then the persistent online sort handler receives the selection
    expect(selectedSort).toEqual({ sort: 'date', direction: 'descending' });
  });

  it('shows the load error and retries when requested', () => {
    // Given loading failed for an active source
    let retryCount = 0;
    musicSourceState = {
      ...musicSourceState,
      activeSource: 'local',
      error: 'Could not load tracks. Try again.',
      retry: () => {
        retryCount += 1;
      },
    };

    // When the error action is pressed
    render(makeHome());
    fireEvent.click(screen.getByText('Try again'));

    // Then the source load is retried
    expect(screen.getByText('Can’t load your songs')).toBeTruthy();
    expect(retryCount).toBe(1);
  });

  it('queues a random batch from the active source and plays its first song', async () => {
    // Given a Jellyfin library with a track playing and random picks available
    const randomTracks = [RANDOM_TRACK, { ...RANDOM_TRACK, id: 'track-10' }];
    const requests: Array<readonly [string, string | null]> = [];
    let playedTrackId = '';
    randomTracksSpy.mockImplementation(async (source, excludedTrackId) => {
      requests.push([source, excludedTrackId]);
      return randomTracks;
    });
    musicSourceState = { ...musicSourceState, activeSource: 'jellyfin', tracks: [TRACK] };
    playerState = {
      ...playerState,
      currentTrack: TRACK,
      toggleTrack: (track) => {
        playedTrackId = track.id;
      },
    };

    // When Shuffle is pressed
    render(makeHome());
    fireEvent.click(screen.getByText('Shuffle'));

    // Then the batch becomes the queue and its first song plays
    await waitFor(() => expect(playedTrackId).toBe('track-9'));
    expect(requests).toEqual([['jellyfin', TRACK.id]]);
    expect(playerControlsSpy.mock.lastCall?.[0]).toEqual(randomTracks);
  });

  it('returns to the visible list when a listed song is tapped', async () => {
    // Given random playback queued from a Jellyfin library
    randomTracksSpy.mockImplementation(async () => [RANDOM_TRACK]);
    musicSourceState = { ...musicSourceState, activeSource: 'jellyfin', tracks: [TRACK] };
    render(makeHome());
    fireEvent.click(screen.getByText('Shuffle'));
    await waitFor(() => expect(playerControlsSpy.mock.lastCall?.[0]).toEqual([RANDOM_TRACK]));

    // When a song in the list is tapped
    fireEvent.click(screen.getByText('Track One'));

    // Then playback follows the visible list again
    expect(playerControlsSpy.mock.lastCall?.[0]).toEqual([TRACK]);
  });
});
