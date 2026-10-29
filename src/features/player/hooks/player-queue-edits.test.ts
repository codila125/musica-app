import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import type { AudioPlayer } from 'expo-audio';
import * as audio from 'expo-audio';

import type { Track } from '@/shared/types/track';
import type { PlaybackMode } from '../player.service';
import { PlayerProvider } from '../player-provider';
import { makeAudioStatus } from '../test-helpers';

mock.module('../playback-preferences.store', () => ({
  loadPlaybackMode: async (): Promise<PlaybackMode> => 'normal',
  savePlaybackMode: async (): Promise<void> => {},
}));

const player = {
  play: () => {},
  pause: () => {},
  replace: (_source: { readonly uri: string }) => {},
  seekTo: async (_seconds: number): Promise<void> => {},
  setActiveForLockScreen: (..._arguments: readonly unknown[]) => {},
} as AudioPlayer;

const setAudioModeSpy = spyOn(audio, 'setAudioModeAsync');
const useAudioPlayerSpy = spyOn(audio, 'useAudioPlayer');
const useAudioPlayerStatusSpy = spyOn(audio, 'useAudioPlayerStatus');

useAudioPlayerSpy.mockReturnValue(player);
useAudioPlayerStatusSpy.mockImplementation(() => makeAudioStatus());
const { usePlayer } = await import('./use-player');

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

beforeEach(() => {
  setAudioModeSpy.mockClear().mockResolvedValue(undefined);
  useAudioPlayerSpy.mockClear().mockReturnValue(player);
  useAudioPlayerStatusSpy.mockClear().mockImplementation(() => makeAudioStatus());
});

afterAll(() => {
  setAudioModeSpy.mockRestore();
  useAudioPlayerSpy.mockRestore();
  useAudioPlayerStatusSpy.mockRestore();
});

describe('player queue edits', () => {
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
});
