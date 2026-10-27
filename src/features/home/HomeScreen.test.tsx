import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as musicSourceHook from '@/features/library/hooks/use-music-source';
import * as randomTracksService from '@/features/library/random-tracks.service';
import * as sortHook from '@/features/player/hooks/use-persistent-sort-selection';
import * as playerHook from '@/features/player/hooks/use-player';
import type { PlaybackMode } from '@/features/player/player.service';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from './sort.service';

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

type PlaylistCollectionsState = {
  readonly playlists: readonly PlaylistSummary[];
  readonly favoriteIds: readonly string[];
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly refresh: () => void;
  readonly create: (name: string) => Promise<boolean>;
  readonly deletePlaylist: (playlistId: string) => Promise<boolean>;
  readonly addTrack: (playlistId: string, trackId: string) => Promise<boolean>;
  readonly removeTrack: (playlistId: string, entryId: string) => Promise<boolean>;
  readonly setFavorite: (trackId: string, isFavorite: boolean) => Promise<boolean>;
};

type PlayerState = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly queueTracks: readonly Track[];
  readonly currentTime: number;
  readonly duration: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly playbackMode: PlaybackMode;
  readonly seekTo: () => void;
  readonly toggleCurrentTrack: () => void;
  readonly cyclePlaybackMode: () => void;
  readonly toggleTrack: (track: Track) => void;
  readonly playTrackNext: () => void;
  readonly removeQueueTrack: () => void;
  readonly reorderQueueTrack: () => void;
  readonly playNext: () => void;
  readonly playPrevious: () => void;
};

let musicSourceState: MusicSourceState;
let playerState: PlayerState;
let sortState: SortState;
let playlistCollectionsState: PlaylistCollectionsState;

const musicSourceSpy = spyOn(musicSourceHook, 'useMusicSource');
const playerControlsSpy = spyOn(playerHook, 'usePlayerControls');
const playerProgressSpy = spyOn(playerHook, 'usePlayerProgress');
const sortSpy = spyOn(sortHook, 'usePersistentSortSelection');
const playlistCollectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections');
const randomTracksSpy = spyOn(randomTracksService, 'fetchRandomTracks');

const { HomeScreen } = await import('./HomeScreen');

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
  playerState = {
    currentTrack: null,
    isPlaying: false,
    queueTracks: [],
    currentTime: 0,
    duration: 0,
    hasNext: false,
    hasPrevious: false,
    playbackMode: 'normal',
    seekTo: () => {},
    toggleCurrentTrack: () => {},
    cyclePlaybackMode: () => {},
    toggleTrack: () => {},
    playTrackNext: () => {},
    removeQueueTrack: () => {},
    reorderQueueTrack: () => {},
    playNext: () => {},
    playPrevious: () => {},
  };
  sortState = {
    sortSelection: { sort: 'alphabetical', direction: 'ascending' },
    setSortSelection: () => {},
  };
  playlistCollectionsState = {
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
  };
  musicSourceSpy.mockImplementation(() => musicSourceState);
  playerControlsSpy.mockImplementation(() => playerState);
  playerProgressSpy.mockImplementation(() => ({
    currentTime: playerState.currentTime,
    duration: playerState.duration,
  }));
  sortSpy.mockImplementation(() => sortState);
  playlistCollectionsSpy.mockImplementation(() => playlistCollectionsState);
});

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
    const view = render(<HomeScreen />);
    const initialRenderCount = artworkSpy.mock.calls.length;

    // When playback moves to the second track
    playerState = { ...playerState, currentTrack: secondTrack };
    view.rerender(<HomeScreen />);

    // Then only the previous and current rows and player artwork render again
    try {
      expect(artworkSpy.mock.calls.length - initialRenderCount).toBe(3);
    } finally {
      artworkSpy.mockRestore();
    }
  });

  it('offers removal for a track already in Favorites', () => {
    // Given a loaded track that appears in the Favorites ids
    musicSourceState = { ...musicSourceState, activeSource: 'jellyfin', tracks: [TRACK] };
    playlistCollectionsState = { ...playlistCollectionsState, favoriteIds: [TRACK.id] };

    // When the track actions are opened
    render(<HomeScreen />);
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
    render(<HomeScreen />);

    // When the player heart is pressed
    fireEvent.click(screen.getByLabelText('Like track'));

    // Then the current track is added to Favorites
    expect(favoritedTrackId).toBe(TRACK.id);
  });

  it('does not rerender the track list for playback progress updates', () => {
    // Given a loaded source with one visible track
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    const view = render(<HomeScreen />);
    const initialArtworkRenderCount = artworkSpy.mock.calls.length;

    // When playback progress changes without changing the track list
    playerState = { ...playerState, currentTime: 1 };
    view.rerender(<HomeScreen />);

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
    render(<HomeScreen />);
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Add to Road trip'));

    // Then the selected server playlist receives that track
    expect({ playlistId: addedPlaylistId, trackId: addedTrackId }).toEqual({
      playlistId: 'playlist-1',
      trackId: TRACK.id,
    });
  });

  it('points to Settings when no source is available', async () => {
    // Given no local permission and no remote connections (test stubs)

    // When the home screen renders
    render(<HomeScreen />);

    // Then it hints at setting up a source in Settings
    await waitFor(() => expect(screen.getByText(/settings/i)).toBeTruthy());
  });

  it('shows the loading indicator while a source is loading', () => {
    // Given a source whose first page is still loading
    musicSourceState = { ...musicSourceState, activeSource: 'local', isLoading: true };

    // When the home screen renders
    render(<HomeScreen />);

    // Then loading is visible
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('shows tracks and playback controls for a loaded source', () => {
    // Given a loaded source with a current track
    let toggleCount = 0;
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    playerState = {
      ...playerState,
      currentTrack: TRACK,
      duration: 60,
      toggleCurrentTrack: () => {
        toggleCount += 1;
      },
    };

    // When the home screen renders and play is pressed
    render(<HomeScreen />);
    fireEvent.click(screen.getByLabelText('Play'));

    // Then the track list and player controls remain connected
    expect(screen.getAllByText('Track One').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Play')).toBeTruthy();
    expect(toggleCount).toBe(1);
  });

  it('keeps sort in the top controls and puts shuffle in the player', () => {
    // Given a loaded Jellyfin source with a track playing
    musicSourceState = {
      ...musicSourceState,
      available: ['jellyfin'],
      activeSource: 'jellyfin',
      tracks: [TRACK],
    };
    playerState = { ...playerState, currentTrack: TRACK };

    // When the Home screen renders
    render(<HomeScreen />);
    const shuffleButton = screen.getByTestId('shuffle-button');
    const playerOverlay = screen.getByTestId('player-bar-overlay');

    // Then sort stays available above the list and shuffle belongs to the player
    expect(screen.getByTestId('sort-button')).toBeTruthy();
    expect(playerOverlay.contains(shuffleButton)).toBe(true);
  });

  it('hides download actions for local music', () => {
    // Given local tracks with a current track playing
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };
    playerState = { ...playerState, currentTrack: { ...TRACK, id: 'current-track' } };

    // When the home screen renders
    render(<HomeScreen />);
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then neither the track menu nor the player bar offers a download
    expect(screen.queryByText('Download')).toBeNull();
    expect(screen.queryByLabelText('Download track')).toBeNull();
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
    render(<HomeScreen />);
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then both download actions remain available
    expect(screen.getByText('Download')).toBeTruthy();
    expect(screen.getByLabelText('Download track')).toBeTruthy();
  });

  it('shows the centered native search control for a loaded source', () => {
    // Given a loaded music source
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };

    // When the home screen renders
    render(<HomeScreen />);

    // Then the search control is available with the other top controls
    expect(screen.getByTestId('search-button')).toBeTruthy();
  });

  it('does not render source selection on Home', () => {
    // Given a loaded music source
    musicSourceState = { ...musicSourceState, activeSource: 'local', tracks: [TRACK] };

    // When the Home screen renders
    render(<HomeScreen />);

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
    render(<HomeScreen />);
    fireEvent.click(screen.getByText('Date added · Newest first'));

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
    render(<HomeScreen />);
    fireEvent.click(screen.getByText('Try again'));

    // Then the source load is retried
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

    // When the random button is pressed
    render(<HomeScreen />);
    fireEvent.click(screen.getByLabelText('Play a random song'));

    // Then the batch becomes the queue and its first song plays
    await waitFor(() => expect(playedTrackId).toBe('track-9'));
    expect(requests).toEqual([['jellyfin', TRACK.id]]);
    expect(playerControlsSpy.mock.lastCall?.[0]).toEqual(randomTracks);
  });

  it('returns to the visible list when a listed song is tapped', async () => {
    // Given random playback queued from a Jellyfin library
    randomTracksSpy.mockImplementation(async () => [RANDOM_TRACK]);
    musicSourceState = { ...musicSourceState, activeSource: 'jellyfin', tracks: [TRACK] };
    render(<HomeScreen />);
    fireEvent.click(screen.getByLabelText('Play a random song'));
    await waitFor(() => expect(playerControlsSpy.mock.lastCall?.[0]).toEqual([RANDOM_TRACK]));

    // When a song in the list is tapped
    fireEvent.click(screen.getByText('Track One'));

    // Then playback follows the visible list again
    expect(playerControlsSpy.mock.lastCall?.[0]).toEqual([TRACK]);
  });
});
