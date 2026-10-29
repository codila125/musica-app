import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import {
  type AudioPlaylistStatus,
  type FakeAudioPlaylist,
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import type { Track } from '@/shared/types/track';
import type { PlaybackMode } from '../player.service';

let savedPlaybackMode: PlaybackMode = 'normal';
let audioStatus: AudioPlaylistStatus;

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

let fake: FakeAudioPlaylist = makeFakeAudioPlaylist();
const spies = spyOnAudioPlaylist();

spies.useAudioPlaylist.mockImplementation(() => fake.playlist);
const { PlayerProvider } = await import('../player-provider');
const { usePlayer } = await import('./use-player');

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

beforeEach(() => {
  savedPlaybackMode = 'normal';
  audioStatus = makeAudioPlaylistStatus();
  fake = makeFakeAudioPlaylist();
  spies.setAudioModeAsync.mockClear().mockResolvedValue(undefined);
  spies.useAudioPlaylist.mockClear().mockImplementation(() => fake.playlist);
  spies.useAudioPlaylistStatus.mockClear();
});

afterAll(() => {
  spies.restore();
});

describe('repeat-current-track playback', () => {
  it('restarts at zero instead of advancing to the next track', async () => {
    // Given two tracks with the first playing in repeat mode
    const first = makeTrack('first');
    const second = makeTrack('second');
    let publishStatus: (status: AudioPlaylistStatus) => void = () => {};
    spies.useAudioPlaylistStatus.mockImplementation(() => {
      const [status, setStatus] = useState(audioStatus);
      publishStatus = setStatus;
      return status;
    });
    const { result } = renderHook(() => usePlayer([first, second], 'local'), {
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(result.current.playbackMode).toBe('normal'));
    act(() => result.current.toggleTrack(first));
    act(() => result.current.cyclePlaybackMode());
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('repeat'));
    const seekToSpy = spyOn(fake.playlist, 'seekTo').mockImplementation(async (seconds) => {
      audioStatus = { ...audioStatus, currentTime: seconds, didJustFinish: false };
      publishStatus(audioStatus);
    });
    const playSpy = spyOn(fake.playlist, 'play');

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
  });
});
