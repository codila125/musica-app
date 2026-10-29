import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';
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
let publishStatus: (status: AudioPlaylistStatus) => void = () => {};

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
  subscribeToTrackCache: (_listener: () => void): (() => void) => () => {},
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
  spies.useAudioPlaylistStatus.mockClear().mockImplementation(() => {
    const [status, setStatus] = useState(audioStatus);
    publishStatus = setStatus;
    return status;
  });
});

afterAll(() => {
  spies.restore();
});

async function renderRepeatingPlayer() {
  const first = makeTrack('first');
  const second = makeTrack('second');
  const view = renderHook(() => usePlayer([first, second], 'local'), { wrapper: PlayerProvider });
  await waitFor(() => expect(view.result.current.playbackMode).toBe('normal'));
  act(() => view.result.current.toggleTrack(first));
  act(() => view.result.current.cyclePlaybackMode());
  act(() => view.result.current.cyclePlaybackMode());
  await waitFor(() => expect(view.result.current.playbackMode).toBe('repeat'));
  return view;
}

function loopWrites(): readonly unknown[] {
  return fake.calls.filter((call) => call.method === 'loop').map((call) => call.arguments[0]);
}

describe('repeat-current-track playback', () => {
  it('sets the native loop to single in repeat mode', async () => {
    // Given the first of two tracks playing

    // When the playback mode cycles to repeat
    await renderRepeatingPlayer();

    // Then native loops the current track
    expect(loopWrites().at(-1)).toBe('single');
  });

  it('sets the native loop back to none when leaving repeat', async () => {
    // Given a track playing in repeat mode
    const { result } = await renderRepeatingPlayer();

    // When the playback mode cycles on to normal
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('normal'));

    // Then native stops looping
    expect(loopWrites()).toEqual(['single', 'none']);
  });

  it('does not seek or reload when a track finishes in repeat mode', async () => {
    // Given a track playing in repeat mode
    const { result } = await renderRepeatingPlayer();
    fake.calls.length = 0;

    // When the audio reports the track has finished
    await act(async () => {
      audioStatus = { ...audioStatus, didJustFinish: true, currentTime: 1, duration: 1 };
      publishStatus(audioStatus);
      await Promise.resolve();
    });

    // Then native handles the restart and the track stays current
    expect(fake.calls).toEqual([]);
    expect(result.current.currentTrack?.id).toBe('first');
  });
});

describe('repeat lock screen refresh', () => {
  it('re-activates the lock screen when the repeating track wraps', async () => {
    // Given a track playing in repeat mode
    await renderRepeatingPlayer();
    const activationsBefore = fake.calls.filter(
      (call) => call.method === 'setActiveForLockScreen',
    ).length;

    // When native loops the track back to its start
    await act(async () => {
      audioStatus = { ...audioStatus, currentTime: 59, duration: 60, playing: true };
      publishStatus(audioStatus);
      await Promise.resolve();
    });
    await act(async () => {
      audioStatus = { ...audioStatus, currentTime: 0.5 };
      publishStatus(audioStatus);
      await Promise.resolve();
    });

    // Then the session is rebuilt with the same metadata so the scrubber resets
    const activations = fake.calls.filter((call) => call.method === 'setActiveForLockScreen');
    expect(activations).toHaveLength(activationsBefore + 1);
    expect(activations.at(-1)?.arguments[1]).toEqual({ title: 'first' });
  });
});
