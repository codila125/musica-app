import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { AudioPlayer, AudioStatus } from 'expo-audio';
import * as audio from 'expo-audio';
import { useState } from 'react';

import type { Track } from '@/shared/types/track';
import type { PlaybackMode } from '../player.service';

let savedPlaybackMode: PlaybackMode = 'normal';
let audioStatus: AudioStatus;

mock.module('../playback-preferences.store', () => ({
  loadPlaybackMode: async (): Promise<PlaybackMode> => savedPlaybackMode,
  savePlaybackMode: async (_scope: string, mode: PlaybackMode): Promise<void> => {
    savedPlaybackMode = mode;
  },
}));

mock.module('@/lib/track-cache', () => ({
  cachedUri: (_track: Track): null => null,
  cacheTrack: async (_track: Track): Promise<null> => null,
  markCachedTrackActive: (_track: Track | null): void => {},
  pruneCache: (_tracks: readonly Track[]): void => {},
}));

function makeAudioStatus(overrides: Partial<AudioStatus> = {}): AudioStatus {
  return {
    id: 'repeat-player',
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

const player = {
  loop: false,
  addListener: (_eventName: string, _listener: () => void) => ({ remove: () => {} }),
  play: () => {},
  pause: () => {},
  replace: (_source: { readonly uri: string }) => {},
  seekTo: async (_seconds: number): Promise<void> => {},
  setActiveForLockScreen: (..._arguments: readonly unknown[]) => {},
} as AudioPlayer;
const setAudioModeSpy = spyOn(audio, 'setAudioModeAsync');
const useAudioPlayerSpy = spyOn(audio, 'useAudioPlayer');
const useAudioPlayerStatusSpy = spyOn(audio, 'useAudioPlayerStatus');
const seekToSpy = spyOn(player, 'seekTo');
const playSpy = spyOn(player, 'play');

useAudioPlayerSpy.mockReturnValue(player);
const { PlayerProvider } = await import('../player-provider');
const { usePlayer } = await import('./use-player');

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

beforeEach(() => {
  savedPlaybackMode = 'normal';
  audioStatus = makeAudioStatus();
  player.loop = false;
  setAudioModeSpy.mockClear().mockResolvedValue(undefined);
  useAudioPlayerSpy.mockClear().mockReturnValue(player);
  useAudioPlayerStatusSpy.mockClear();
  seekToSpy.mockClear().mockResolvedValue(undefined);
  playSpy.mockClear();
});

afterAll(() => {
  setAudioModeSpy.mockRestore();
  useAudioPlayerSpy.mockRestore();
  useAudioPlayerStatusSpy.mockRestore();
  seekToSpy.mockRestore();
  playSpy.mockRestore();
});

describe('repeat-current-track playback', () => {
  it('restarts at zero instead of advancing to the next track', async () => {
    // Given two tracks with the first playing in repeat mode
    const first = makeTrack('first');
    const second = makeTrack('second');
    player.loop = true;
    let publishStatus: (status: AudioStatus) => void = () => {};
    useAudioPlayerStatusSpy.mockImplementation(() => {
      const [status, setStatus] = useState(audioStatus);
      publishStatus = setStatus;
      return status;
    });
    const { result } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(result.current.playbackMode).toBe('normal'));
    expect(player.loop).toBe(false);
    act(() => result.current.toggleTrack(first));
    act(() => result.current.cyclePlaybackMode());
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('repeat'));
    seekToSpy.mockImplementation(async (seconds) => {
      audioStatus = { ...audioStatus, currentTime: seconds, didJustFinish: false };
      publishStatus(audioStatus);
    });
    playSpy.mockClear();

    // When the audio reports the track has finished
    await act(async () => {
      audioStatus = { ...audioStatus, didJustFinish: true, currentTime: 1, duration: 1 };
      publishStatus(audioStatus);
      await Promise.resolve();
      await Promise.resolve();
    });

    // Then the same track restarts at zero and begins playing again
    expect(result.current.currentTrack?.id).toBe('first');
    expect(result.current.currentTime).toBe(0);
    expect(seekToSpy).toHaveBeenCalledWith(0);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(player.loop).toBe(false);
  });
});
