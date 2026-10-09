import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import type { AudioEvents, AudioPlayer, AudioStatus } from 'expo-audio';

import * as audio from 'expo-audio';
import { createElement, useState } from 'react';
import type { Track } from '@/shared/types/track';
import type { PlaybackMode } from '../player.service';

import {
  PlayerProvider,
  useSharedPlayerControls,
  useSharedPlayerProgress,
} from '../player-provider';

let savedPlaybackModeByScope = new Map<string, PlaybackMode>();
let savedPlaybackModeScope = '';
let savedPlaybackModeValue: PlaybackMode = 'normal';
let loadPlaybackModeError: Error | null = null;
let savePlaybackModeError: Error | null = null;
let isPlaybackModeLoadDelayed = false;
let releasePlaybackModeLoad: ((mode: PlaybackMode) => void) | null = null;

mock.module('../playback-preferences.store', () => ({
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

function makeAudioStatus(overrides: Partial<AudioStatus> = {}): AudioStatus {
  return {
    id: 'test-player',
    currentTime: 0,
    playbackState: 'idle',
    timeControlStatus: 'paused',
    reasonForWaitingToPlay: '',
    mute: false,
    duration: 0,
    playing: false,
    loop: false,
    didJustFinish: false,
    isBuffering: false,
    isLoaded: true,
    playbackRate: 1,
    shouldCorrectPitch: true,
    isLive: false,
    currentOffsetFromLive: null,
    error: null,
    ...overrides,
  };
}

let audioStatus = makeAudioStatus();
let remoteListeners: Partial<AudioEvents> = {};
function addListener<EventName extends keyof AudioEvents>(
  eventName: EventName,
  listener: AudioEvents[EventName],
): ReturnType<AudioPlayer['addListener']> {
  remoteListeners[eventName] = listener;
  return {
    remove: () => {
      delete remoteListeners[eventName];
    },
  };
}
const player = {
  addListener,
  play: () => {},
  pause: () => {},
  replace: (_source: { readonly uri: string }) => {},
  seekTo: async (_seconds: number): Promise<void> => {},
  setActiveForLockScreen: (..._arguments: readonly unknown[]) => {},
} as AudioPlayer;

const setAudioModeSpy = spyOn(audio, 'setAudioModeAsync');
const useAudioPlayerSpy = spyOn(audio, 'useAudioPlayer');
const useAudioPlayerStatusSpy = spyOn(audio, 'useAudioPlayerStatus');
const replaceSpy = spyOn(player, 'replace');
const setActiveForLockScreenSpy = spyOn(player, 'setActiveForLockScreen');
const seekToSpy = spyOn(player, 'seekTo');

useAudioPlayerSpy.mockReturnValue(player);
useAudioPlayerStatusSpy.mockImplementation(() => audioStatus);
const { usePlayer } = await import('./use-player');

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

beforeEach(() => {
  audioStatus = makeAudioStatus();
  remoteListeners = {};
  savedPlaybackModeByScope = new Map();
  savedPlaybackModeScope = '';
  savedPlaybackModeValue = 'normal';
  loadPlaybackModeError = null;
  savePlaybackModeError = null;
  isPlaybackModeLoadDelayed = false;
  releasePlaybackModeLoad = null;
  setAudioModeSpy.mockClear().mockResolvedValue(undefined);
  useAudioPlayerSpy.mockClear().mockReturnValue(player);
  useAudioPlayerStatusSpy.mockClear().mockImplementation(() => audioStatus);
  replaceSpy.mockClear();
  setActiveForLockScreenSpy.mockClear();
  seekToSpy.mockClear().mockResolvedValue(undefined);
});

afterAll(() => {
  setAudioModeSpy.mockRestore();
  useAudioPlayerSpy.mockRestore();
  useAudioPlayerStatusSpy.mockRestore();
  replaceSpy.mockRestore();
  setActiveForLockScreenSpy.mockRestore();
  seekToSpy.mockRestore();
});

describe('usePlayer', () => {
  it('updates progress consumers without rerendering control consumers', () => {
    // Given separate consumers for player controls and playback progress
    let publishStatus: (status: AudioStatus) => void = () => {};
    let controlsRenderCount = 0;
    let progressRenderCount = 0;

    function StatusSource(): AudioStatus {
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

    useAudioPlayerStatusSpy.mockImplementation(StatusSource);
    const view = render(
      createElement(
        PlayerProvider,
        null,
        createElement(ControlsProbe),
        createElement(ProgressProbe),
      ),
    );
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
      useAudioPlayerStatusSpy.mockImplementation(() => audioStatus);
    }
  });

  it('uses a lower-frequency status update interval for app responsiveness', () => {
    // Given the shared player is created for a music source
    renderHook(() => usePlayer([], 'local'), { wrapper: PlayerProvider });

    // When the player is initialized

    // Then playback status is not broadcast every 100 milliseconds
    expect(useAudioPlayerSpy).toHaveBeenCalledWith(null, { updateInterval: 500 });
  });

  it('exposes progress state for the current track', () => {
    // Given a track available to the player
    const track = makeTrack('track');

    // When the player hook renders
    const { result } = renderHook(() => usePlayer([track], 'local'), { wrapper: PlayerProvider });
    act(() => result.current.toggleTrack(track));

    // Then the progress bar receives a zero position and the track duration
    expect(result.current.currentTime).toBe(0);
    expect(result.current.duration).toBe(1);
  });

  it('keeps a mode selected before its saved preference finishes loading', async () => {
    // Given playback mode storage has not returned yet
    isPlaybackModeLoadDelayed = true;
    const { result } = renderHook(() => usePlayer([], 'local'), { wrapper: PlayerProvider });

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

  it('clears the current track when the music source changes', () => {
    // Given a track playing from the local source
    const track = makeTrack('local-track');
    const { result, rerender } = renderHook(
      ({ source }: { source: string | null }) => usePlayer([track], source),
      { initialProps: { source: 'local' }, wrapper: PlayerProvider },
    );
    act(() => result.current.toggleTrack(track));

    // When the active source changes
    rerender({ source: 'jellyfin' });

    // Then the old source's track is no longer loaded
    expect(result.current.currentTrack).toBeNull();
  });

  it('moves to adjacent tracks with next and previous controls', () => {
    // Given two tracks with the first one playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When next and previous are pressed
    act(() => result.current.playNext());
    const nextTrack = result.current.currentTrack;
    act(() => result.current.playPrevious());

    // Then playback moves forward and back through the queue
    expect(nextTrack?.id).toBe('second');
    expect(result.current.currentTrack?.id).toBe('first');
  });

  it('moves a selected track to the front of the upcoming queue', () => {
    // Given the first of three tracks playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const third = makeTrack('third');
    const { result } = renderHook(() => usePlayer([first, second, third], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the third track is marked to play next
    act(() => result.current.playTrackNext(third));

    // Then it becomes the next track in the shared playback queue
    expect(result.current.queueTracks.map((track) => track.id)).toEqual([
      'first',
      'third',
      'second',
    ]);
    act(() => result.current.playNext());
    expect(result.current.currentTrack?.id).toBe('third');
  });

  it('removes a selected upcoming track from the playback queue', () => {
    // Given the first of three tracks playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const third = makeTrack('third');
    const { result } = renderHook(() => usePlayer([first, second, third], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the second track is removed from Up Next
    act(() => result.current.removeQueueTrack(second));

    // Then it leaves the queue and the next track remains playable
    expect(result.current.queueTracks.map((track) => track.id)).toEqual(['first', 'third']);
    act(() => result.current.playNext());
    expect(result.current.currentTrack?.id).toBe('third');
  });

  it('reorders upcoming tracks in the shared playback queue', () => {
    // Given the first of three tracks playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const third = makeTrack('third');
    const { result } = renderHook(() => usePlayer([first, second, third], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the third track is moved to the start of Up Next
    act(() => result.current.reorderQueueTrack(third, 0));

    // Then it becomes the next playable track
    expect(result.current.queueTracks.map((track) => track.id)).toEqual([
      'first',
      'third',
      'second',
    ]);
    act(() => result.current.playNext());
    expect(result.current.currentTrack?.id).toBe('third');
  });

  it('advances when the current track finishes', () => {
    // Given the first track is playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result, rerender } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the audio boundary reports that the track finished
    audioStatus = { ...audioStatus, didJustFinish: true, currentTime: 1, duration: 1 };
    rerender();

    // Then the next track starts
    expect(result.current.currentTrack?.id).toBe('second');
  });

  it('keeps playing a new round when the last track finishes', () => {
    // Given the last of two tracks is playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result, rerender } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(second));

    // When the audio boundary reports that the track finished
    audioStatus = { ...audioStatus, didJustFinish: true, currentTime: 1, duration: 1 };
    rerender();

    // Then playback continues with the other track instead of stopping
    expect(result.current.currentTrack?.id).toBe('first');
  });

  it('starts a new round when next is pressed on the last track', () => {
    // Given the last of two tracks is playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(second));

    // When next is pressed
    act(() => result.current.playNext());

    // Then playback continues with the other track and can step back
    expect(result.current.currentTrack?.id).toBe('first');
    expect(result.current.hasPrevious).toBe(true);
  });

  it('offers a next track on the last track of a multi-track source', () => {
    // Given two tracks in the source
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });

    // When the last track plays
    act(() => result.current.toggleTrack(second));

    // Then a next track is still available
    expect(result.current.hasNext).toBe(true);
  });

  it('shows next and previous track controls on the lock screen', () => {
    // Given a track in the source
    const first = makeTrack('first');
    const { result } = renderHook(() => usePlayer([first], 'local'), {
      wrapper: PlayerProvider,
    });

    // When the track starts
    act(() => result.current.toggleTrack(first));

    // Then the lock screen offers track navigation
    expect(setActiveForLockScreenSpy).toHaveBeenLastCalledWith(
      true,
      { title: 'first' },
      { showNextTrack: true, showPreviousTrack: true },
    );
  });

  it('plays the next track when the lock screen asks for it', () => {
    // Given the first of two tracks is playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the lock screen next button is pressed
    act(() => remoteListeners.remoteNextTrack?.());

    // Then the next track starts
    expect(result.current.currentTrack?.id).toBe('second');
  });

  it('plays the previous track when the lock screen asks for it', () => {
    // Given the second of two tracks is playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const { result } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(second));

    // When the lock screen previous button is pressed
    act(() => remoteListeners.remotePreviousTrack?.());

    // Then the previous track starts
    expect(result.current.currentTrack?.id).toBe('first');
  });

  it('reports a seek failure without throwing', async () => {
    // Given the audio player rejects a seek
    seekToSpy.mockRejectedValue(new Error('seek failed'));
    let warningCount = 0;
    const previousWarn = console.warn;
    console.warn = () => {
      warningCount += 1;
    };
    const { result } = renderHook(() => usePlayer([], 'local'), { wrapper: PlayerProvider });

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
    const { result } = renderHook(() => usePlayer([], 'offline'), { wrapper: PlayerProvider });
    await waitFor(() => expect(result.current.playbackMode).toBe('repeat'));

    // Then repeat-current-track mode is restored
    expect(result.current.playbackMode).toBe('repeat');
  });

  it('saves playback mode changes for the current playback context', async () => {
    // Given an online player with its preference loaded
    const { result } = renderHook(() => usePlayer([], 'local'), { wrapper: PlayerProvider });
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
    const { result } = renderHook(() => usePlayer([], 'local'), { wrapper: PlayerProvider });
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
    const { result } = renderHook(() => usePlayer([], 'offline'), { wrapper: PlayerProvider });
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
    const tracks = [makeTrack('first'), makeTrack('second')];
    const { result, rerender } = renderHook(
      ({ isFocused }: { readonly isFocused: boolean }) =>
        usePlayer(tracks, 'playlist:one', isFocused),
      { initialProps: { isFocused: true }, wrapper: PlayerProvider },
    );
    await waitFor(() => expect(result.current.queueTracks).toEqual(tracks));

    // When the screen loses focus before playback starts
    rerender({ isFocused: false });

    // Then its unused queue is released
    await waitFor(() => expect(result.current.queueTracks).toEqual([]));
  });

  it('retains the queue needed by playback after its screen loses focus', async () => {
    // Given a playlist queue whose first track is playing
    const first = makeTrack('first');
    const tracks = [first, makeTrack('second')];
    const { result, rerender } = renderHook(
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

  it('shares one player and queue state between online and offline playback', () => {
    // Given online and offline pages with separate queues
    const onlineTrack = makeTrack('online');
    const offlineFirst = { ...makeTrack('online'), uri: 'file:///offline-online.mp3' };
    const offlineSecond = makeTrack('offline-second');
    const onlineTracks = [onlineTrack];
    const offlineTracks = [offlineFirst, offlineSecond];
    const { result } = renderHook(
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
    expect(replaceSpy).toHaveBeenLastCalledWith({ uri: offlineFirst.uri });
    act(() => result.current.offline.playNext());

    // Then both pages observe the same player and the offline queue advances
    expect(result.current.online.currentTrack?.id).toBe('offline-second');
    expect(result.current.offline.currentTrack?.id).toBe('offline-second');
  });
});
