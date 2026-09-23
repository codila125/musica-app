import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as musicSourceHook from '@/features/library/hooks/use-music-source';
import * as sortHook from '@/features/player/hooks/use-persistent-sort-selection';
import * as playerHook from '@/features/player/hooks/use-player';
import * as trackArtwork from '@/shared/components/TrackArtwork';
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

type PlayerState = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly queueTracks: readonly Track[];
  readonly currentTime: number;
  readonly duration: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly isShuffled: boolean;
  readonly seekTo: () => void;
  readonly toggleCurrentTrack: () => void;
  readonly toggleShuffle: () => void;
  readonly toggleTrack: () => void;
  readonly playTrackNext: () => void;
  readonly removeQueueTrack: () => void;
  readonly reorderQueueTrack: () => void;
  readonly playNext: () => void;
  readonly playPrevious: () => void;
};

let musicSourceState: MusicSourceState;
let playerState: PlayerState;
let sortState: SortState;

const musicSourceSpy = spyOn(musicSourceHook, 'useMusicSource');
const playerControlsSpy = spyOn(playerHook, 'usePlayerControls');
const playerProgressSpy = spyOn(playerHook, 'usePlayerProgress');
const sortSpy = spyOn(sortHook, 'usePersistentSortSelection');

const { HomeScreen } = await import('./HomeScreen');

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 60_000,
};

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
    isShuffled: false,
    seekTo: () => {},
    toggleCurrentTrack: () => {},
    toggleShuffle: () => {},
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
  musicSourceSpy.mockImplementation(() => musicSourceState);
  playerControlsSpy.mockImplementation(() => playerState);
  playerProgressSpy.mockImplementation(() => ({
    currentTime: playerState.currentTime,
    duration: playerState.duration,
  }));
  sortSpy.mockImplementation(() => sortState);
});

afterAll(() => {
  musicSourceSpy.mockRestore();
  playerControlsSpy.mockRestore();
  playerProgressSpy.mockRestore();
  sortSpy.mockRestore();
});

describe('HomeScreen', () => {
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
});
