import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, type RenderHookResult, render, waitFor } from '@testing-library/react';
import { createElement, useState } from 'react';
import type { PlaybackMode } from '@/features/player/player.service';
import {
  PlayerProvider,
  useSharedPlayerControls,
  useSharedPlayerProgress,
} from '@/features/player/player-provider';
import {
  type AudioPlaylistStatus,
  type FakeAudioPlaylist,
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { actAsync, renderHookAct } from '@/lib/react.test-support';
import type { Track } from '@/shared/types/track';

let savedPlaybackModeByScope = new Map<string, PlaybackMode>();
let savedPlaybackModeScope = '';
let savedPlaybackModeValue: PlaybackMode = 'normal';
let loadPlaybackModeError: Error | null = null;
let savePlaybackModeError: Error | null = null;
let isPlaybackModeLoadDelayed = false;
let releasePlaybackModeLoad: ((mode: PlaybackMode) => void) | null = null;

await mockModuleForFile('@/features/player/playback-preferences.store', () => ({
  loadPlaybackMode: async (scope: string): Promise<PlaybackMode> => {
    if (loadPlaybackModeError !== null) throw loadPlaybackModeError;
    if (isPlaybackModeLoadDelayed) {
      return new Promise((resolve) => {
        releasePlaybackModeLoad = resolve;
      });
    }
    return savedPlaybackModeByScope.get(scope) ?? 'normal';
  },
  savePlaybackMode: async (scope: string, mode: PlaybackMode): Promise<void> => {
    if (savePlaybackModeError !== null) throw savePlaybackModeError;
    savedPlaybackModeScope = scope;
    savedPlaybackModeValue = mode;
    savedPlaybackModeByScope.set(scope, mode);
  },
}));

let audioStatus = makeAudioPlaylistStatus();
let fake: FakeAudioPlaylist = makeFakeAudioPlaylist();
const spies = spyOnAudioPlaylist();
const useAudioPlaylistSpy = spies.useAudioPlaylist;
const useAudioPlaylistStatusSpy = spies.useAudioPlaylistStatus;

useAudioPlaylistSpy.mockImplementation(() => fake.playlist);
useAudioPlaylistStatusSpy.mockImplementation(() => audioStatus);
const { usePlayer } = await import('./use-player');

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

beforeEach(() => {
  audioStatus = makeAudioPlaylistStatus();
  fake = makeFakeAudioPlaylist();
  savedPlaybackModeByScope = new Map();
  savedPlaybackModeScope = '';
  savedPlaybackModeValue = 'normal';
  loadPlaybackModeError = null;
  savePlaybackModeError = null;
  isPlaybackModeLoadDelayed = false;
  releasePlaybackModeLoad = null;
  spies.setAudioModeAsync.mockClear().mockResolvedValue(undefined);
  useAudioPlaylistSpy.mockClear().mockImplementation(() => fake.playlist);
  useAudioPlaylistStatusSpy.mockClear().mockImplementation(() => audioStatus);
});

afterAll(() => {
  spies.restore();
});

async function renderTwoTracksPlaying(playing: 'first' | 'second'): Promise<{
  readonly result: RenderHookResult<ReturnType<typeof usePlayer>, unknown>['result'];
  readonly first: Track;
  readonly second: Track;
}> {
  const first = makeTrack('first');
  const second = makeTrack('second');
  const { result } = await renderHookAct(() => usePlayer([first, second], 'local'), {
    wrapper: PlayerProvider,
  });
  act(() => result.current.toggleTrack(playing === 'first' ? first : second));
  return { result, first, second };
}

async function renderFocusedQueue(): Promise<{
  readonly tracks: readonly Track[];
  readonly result: RenderHookResult<ReturnType<typeof usePlayer>, unknown>['result'];
  readonly rerender: (props: { readonly isFocused: boolean }) => void;
}> {
  const tracks = [makeTrack('first'), makeTrack('second')];
  const { result, rerender } = await renderHookAct(
    ({ isFocused }: { readonly isFocused: boolean }) =>
      usePlayer(tracks, 'playlist:one', isFocused),
    { initialProps: { isFocused: true }, wrapper: PlayerProvider },
  );
  await waitFor(() => expect(result.current.queueTracks).toEqual(tracks));
  return { tracks, result, rerender };
}

describe('usePlayer', () => {
  it('updates progress consumers without rerendering control consumers', async () => {
    // Given separate consumers for player controls and playback progress
    let publishStatus: (status: AudioPlaylistStatus) => void = () => {};
    let controlsRenderCount = 0;
    let progressRenderCount = 0;

    function StatusSource(): AudioPlaylistStatus {
      const [status, setStatus] = useState(audioStatus);
      publishStatus = setStatus;
      return status;
    }

    function ControlsProbe(): null {
      useSharedPlayerControls();
      controlsRenderCount += 1;
      return null;
    }

    function ProgressProbe(): null {
      useSharedPlayerProgress();
      progressRenderCount += 1;
      return null;
    }

    useAudioPlaylistStatusSpy.mockImplementation(StatusSource);
    let view!: ReturnType<typeof render>;
    await actAsync(() => {
      view = render(
        createElement(
          PlayerProvider,
          null,
          createElement(ControlsProbe),
          createElement(ProgressProbe),
        ),
      );
    });
    const initialControlsRenderCount = controlsRenderCount;
    const initialProgressRenderCount = progressRenderCount;

    // When the playback position changes
    act(() => {
      publishStatus({ ...audioStatus, currentTime: 1 });
    });

    // Then only the progress consumer rerenders
    try {
      expect(controlsRenderCount).toBe(initialControlsRenderCount);
      expect(progressRenderCount).toBeGreaterThan(initialProgressRenderCount);
    } finally {
      view.unmount();
      useAudioPlaylistStatusSpy.mockImplementation(() => audioStatus);
    }
  });

  it('uses a lower-frequency status update interval for app responsiveness', async () => {
    // Given the shared player is created for a music source
    await renderHookAct(() => usePlayer([], 'local'), { wrapper: PlayerProvider });

    // When the player is initialized

    // Then playback status is not broadcast every 100 milliseconds
    expect(useAudioPlaylistSpy).toHaveBeenCalledWith({ updateInterval: 500 });
  });

  it('exposes progress state for the current track', async () => {
    // Given a track available to the player
    const track = makeTrack('track');

    // When the player hook renders
    const { result } = await renderHookAct(() => usePlayer([track], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(track));

    // Then the progress bar receives a zero position and the track duration
    expect(result.current.currentTime).toBe(0);
    expect(result.current.duration).toBe(1);
  });

  it('keeps a mode selected before its saved preference finishes loading', async () => {
    // Given playback mode storage has not returned yet
    isPlaybackModeLoadDelayed = true;
    const { result } = await renderHookAct(() => usePlayer([], 'local'), {
      wrapper: PlayerProvider,
    });

    // When the user selects shuffle before the preference resolves
    act(() => result.current.cyclePlaybackMode());
    await act(async () => {
      releasePlaybackModeLoad?.('normal');
      await Promise.resolve();
    });

    // Then the selected mode is retained and persisted
    expect(result.current.playbackMode).toBe('shuffle');
    expect(savedPlaybackModeValue).toBe('shuffle');
  });

  it('clears the current track when the music source changes', async () => {
    // Given a track playing from the local source
    const track = makeTrack('local-track');
    const { result, rerender } = await renderHookAct(
      ({ source }: { source: string | null }) => usePlayer([track], source),
      { initialProps: { source: 'local' }, wrapper: PlayerProvider },
    );
    act(() => result.current.toggleTrack(track));

    // When the active source changes
    rerender({ source: 'jellyfin' });

    // Then the old source's track is no longer loaded
    expect(result.current.currentTrack).toBeNull();
  });

  it('moves to adjacent tracks with next and previous controls', async () => {
    // Given two tracks with the first one playing
    const { result } = await renderTwoTracksPlaying('first');

    // When next and previous are pressed
    act(() => result.current.playNext());
    const nextTrack = result.current.currentTrack;
    act(() => result.current.playPrevious());

    // Then playback moves forward and back through the queue
    expect(nextTrack?.id).toBe('second');
    expect(result.current.currentTrack?.id).toBe('first');
  });

  it('advances when the current track finishes', async () => {
    // Given the first track is playing
    const { result } = await renderTwoTracksPlaying('first');

    // When native advances into the queued next track at the end of the first
    act(() => fake.moveNatively(1));

    // Then the next track is current
    expect(result.current.currentTrack?.id).toBe('second');
  });

  it('keeps playing a new round when the last track finishes', async () => {
    // Given the last of two tracks is playing
    const { result } = await renderTwoTracksPlaying('second');

    // When native advances into the queued new-round track at the end of the last
    act(() => fake.moveNatively(2));

    // Then playback continues with the other track instead of stopping
    expect(result.current.currentTrack?.id).toBe('first');
  });

  it('starts a new round when next is pressed on the last track', async () => {
    // Given the last of two tracks is playing
    const { result } = await renderTwoTracksPlaying('second');

    // When next is pressed
    act(() => result.current.playNext());

    // Then playback continues with the other track and can step back
    expect(result.current.currentTrack?.id).toBe('first');
    expect(result.current.hasPrevious).toBe(true);
  });

  it('offers a next track on the last track of a multi-track source', async () => {
    // Given two tracks in the source
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result } = await renderHookAct(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });

    // When the last track plays
    act(() => result.current.toggleTrack(second));

    // Then a next track is still available
    expect(result.current.hasNext).toBe(true);
  });

  it('reports a seek failure without throwing', async () => {
    // Given the audio player rejects a seek
    spyOn(fake.playlist, 'seekTo').mockRejectedValue(new Error('seek failed'));
    let warningCount = 0;
    const previousWarn = console.warn;
    console.warn = () => {
      warningCount += 1;
    };
    const { result } = await renderHookAct(() => usePlayer([], 'local'), {
      wrapper: PlayerProvider,
    });

    // When a seek is requested
    await act(async () => {
      result.current.seekTo(4);
      await Promise.resolve();
      await Promise.resolve();
    });
    console.warn = previousWarn;

    // Then the failure is handled for the caller
    expect(warningCount).toBe(1);
  });

  it('restores playback mode for offline playback', async () => {
    // Given offline playback was previously set to repeat
    savedPlaybackModeByScope.set('offline', 'repeat');

    // When the player loads its offline preference
    const { result } = await renderHookAct(() => usePlayer([], 'offline'), {
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(result.current.playbackMode).toBe('repeat'));

    // Then repeat-current-track mode is restored
    expect(result.current.playbackMode).toBe('repeat');
  });

  it('saves playback mode changes for the current playback context', async () => {
    // Given an online player with its preference loaded
    const { result } = await renderHookAct(() => usePlayer([], 'local'), {
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(result.current.playbackMode).toBe('normal'));

    // When shuffle is selected
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(savedPlaybackModeScope).toBe('online'));

    // Then the online playback mode is saved as shuffle
    expect(savedPlaybackModeValue).toBe('shuffle');
  });

  it('allows playback mode changes after loading the saved preference fails', async () => {
    // Given preference storage rejects the saved playback mode
    loadPlaybackModeError = new Error('storage failed');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = await renderHookAct(() => usePlayer([], 'local'), {
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(warning).toHaveBeenCalled());

    // When the user enables shuffle after the failed load
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(savedPlaybackModeScope).toBe('online'));

    // Then the in-memory change is saved and the load failure is reported
    expect(result.current.playbackMode).toBe('shuffle');
    expect(savedPlaybackModeValue).toBe('shuffle');
    expect(warning).toHaveBeenCalledWith(
      'Failed to load online playback mode preference',
      loadPlaybackModeError,
    );
    warning.mockRestore();
  });

  it('keeps a playback mode change when saving the preference fails', async () => {
    // Given repeat mode was active and preference writes now fail
    savedPlaybackModeByScope.set('offline', 'repeat');
    savePlaybackModeError = new Error('storage failed');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = await renderHookAct(() => usePlayer([], 'offline'), {
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(result.current.playbackMode).toBe('repeat'));

    // When the user changes to normal playback
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(warning).toHaveBeenCalled());

    // Then the current session changes and the failed save is reported
    expect(result.current.playbackMode).toBe('normal');
    expect(warning).toHaveBeenCalledWith(
      'Failed to save offline playback mode preference',
      savePlaybackModeError,
    );
    warning.mockRestore();
  });

  it('releases an idle queue when its screen loses focus', async () => {
    // Given an inactive playlist screen with a registered queue
    const { result, rerender } = await renderFocusedQueue();

    // When the screen loses focus before playback starts
    rerender({ isFocused: false });

    // Then its unused queue is released
    await waitFor(() => expect(result.current.queueTracks).toEqual([]));
  });

  it('restores a released queue when its screen regains focus', async () => {
    // Given a playlist screen whose idle queue was released when it lost focus
    const { tracks, result, rerender } = await renderFocusedQueue();
    rerender({ isFocused: false });
    await waitFor(() => expect(result.current.queueTracks).toEqual([]));

    // When the screen regains focus
    rerender({ isFocused: true });

    // Then its queue is registered again
    await waitFor(() => expect(result.current.queueTracks).toEqual(tracks));
  });

  it('retains the queue needed by playback after its screen loses focus', async () => {
    // Given a playlist queue whose first track is playing
    const first = makeTrack('first');
    const tracks = [first, makeTrack('second')];
    const { result, rerender } = await renderHookAct(
      ({ isFocused }: { readonly isFocused: boolean }) =>
        usePlayer(tracks, 'playlist:one', isFocused),
      { initialProps: { isFocused: true }, wrapper: PlayerProvider },
    );
    await waitFor(() => expect(result.current.queueTracks).toEqual(tracks));
    act(() => result.current.toggleTrack(first));

    // When the screen loses focus during playback
    rerender({ isFocused: false });

    // Then the player can still advance through that queue
    expect(result.current.queueTracks).toEqual(tracks);
    act(() => result.current.playNext());
    expect(result.current.currentTrack?.id).toBe('second');
  });

  it('shares one player and queue state between online and offline playback', async () => {
    // Given online and offline pages with separate queues
    const onlineTrack = makeTrack('online');
    const offlineFirst = { ...makeTrack('online'), uri: 'file:///offline-online.mp3' };
    const offlineSecond = makeTrack('offline-second');
    const onlineTracks = [onlineTrack];
    const offlineTracks = [offlineFirst, offlineSecond];
    const { result } = await renderHookAct(
      () => ({
        online: usePlayer(onlineTracks, 'local', true),
        offline: usePlayer(offlineTracks, 'offline', false),
      }),
      { wrapper: PlayerProvider },
    );

    // When playback moves from the online page to the offline page
    act(() => result.current.online.toggleTrack(onlineTrack));
    expect(result.current.offline.currentTrack?.id).toBe('online');
    act(() => result.current.offline.toggleTrack(offlineFirst));
    expect(fake.sources[fake.playlist.currentIndex]).toBe(offlineFirst.uri);
    act(() => result.current.offline.playNext());

    // Then both pages observe the same player and the offline queue advances
    expect(result.current.online.currentTrack?.id).toBe('offline-second');
    expect(result.current.offline.currentTrack?.id).toBe('offline-second');
  });
});
