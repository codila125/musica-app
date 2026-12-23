import { afterAll, afterEach, beforeEach, expect, spyOn } from 'bun:test';
import { act, type RenderHookResult, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { PlayerProvider } from '@/features/player/player-provider';
import { makeQueue } from '@/features/player/test-helpers';
import {
  type AudioPlaylistStatus,
  type FakeAudioPlaylist,
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import type { Track } from '@/shared/types/track';
import * as shuffleModule from '@/shared/utils/shuffle';
import { type PlayerControls, usePlayer } from './use-player';

export type PlayerWindowHarness = {
  /** The live fake native playlist; a new one replaces it after a playback error. */
  readonly fake: FakeAudioPlaylist;
  /** Publishes a native status reporting that the current item finished. */
  readonly finishTrack: () => void;
  /** Publishes a native status with `overrides` over the defaults. */
  readonly publishStatus: (overrides: Partial<AudioPlaylistStatus>) => void;
  readonly callMethods: () => readonly string[];
};

/** Registers per-test hooks that back the player with a fresh fake native playlist. */
export function setupPlayerWindowHarness(): PlayerWindowHarness {
  const spies = spyOnAudioPlaylist();
  let fake = makeFakeAudioPlaylist();
  let publishStatus: (status: AudioPlaylistStatus) => void = () => {};

  beforeEach(() => {
    fake = makeFakeAudioPlaylist();
    let updateInterval: number | undefined;
    spies.useAudioPlaylist.mockImplementation((options) => {
      // expo-audio builds a new native player whenever its creation options change.
      if (updateInterval !== undefined && options?.updateInterval !== updateInterval) {
        fake = makeFakeAudioPlaylist();
      }
      updateInterval = options?.updateInterval;
      return fake.playlist;
    });
    spies.useAudioPlaylistStatus.mockImplementation((): AudioPlaylistStatus => {
      const [status, setStatus] = useState(makeAudioPlaylistStatus);
      publishStatus = setStatus;
      return status;
    });
    spies.setAudioModeAsync.mockResolvedValue(undefined);
  });

  afterAll(() => {
    spies.restore();
  });

  return {
    get fake(): FakeAudioPlaylist {
      return fake;
    },
    finishTrack: () =>
      act(() => publishStatus(makeAudioPlaylistStatus({ didJustFinish: true, currentTime: 1 }))),
    publishStatus: (overrides) => act(() => publishStatus(makeAudioPlaylistStatus(overrides))),
    callMethods: () => fake.calls.map((call) => call.method),
  };
}

export type RenderedPlayer = RenderHookResult<ReturnType<typeof usePlayer>, unknown> & {
  readonly track: (id: string) => Track;
};

/** Whatever a test rendered that has the player's controls. */
type RenderedControls = {
  readonly result: { readonly current: PlayerControls };
};

/** Renders a focused player over `ids` once its saved playback mode has loaded. */
export async function renderPlayer(
  ids: readonly string[],
  uriPrefix?: string,
): Promise<RenderedPlayer> {
  const tracks = makeQueue(ids, uriPrefix);
  const view = renderHook(() => usePlayer(tracks, 'local'), { wrapper: PlayerProvider });
  await waitFor(() => expect(view.result.current.playbackMode).toBe('normal'));
  return {
    ...view,
    track: (id: string): Track => tracks.find((track) => track.id === id) as Track,
  };
}

/** Makes shuffle reverse its input, so shuffle-mode expectations are fixed, for the calling file. */
export function pinShuffleOrder(): ReturnType<typeof spyOn<typeof shuffleModule, 'shuffle'>> {
  const shuffleSpy = spyOn(shuffleModule, 'shuffle');
  beforeEach(() => {
    shuffleSpy.mockImplementation(<T>(items: readonly T[]): readonly T[] => [...items].reverse());
  });
  afterEach(() => {
    shuffleSpy.mockClear();
  });
  afterAll(() => {
    shuffleSpy.mockRestore();
  });
  return shuffleSpy;
}

/** Moves the native playlist forward `count` times from its live index, as remote Next or auto-advance does. */
export function moveNativeForward(harness: PlayerWindowHarness, count: number): void {
  for (let move = 0; move < count; move += 1) {
    act(() => harness.fake.moveNatively(harness.fake.playlist.currentIndex + 1));
  }
}

/** Moves native forward one index per tick, starting after the current one. */
export function advanceNatively(harness: PlayerWindowHarness, times: number): void {
  for (let move = 1; move <= times; move += 1) act(() => harness.fake.moveNatively(move));
}

/** Presses the in-app Next control `count` times. */
export function pressPlayNext(player: RenderedControls, count: number): void {
  for (let press = 0; press < count; press += 1) act(() => player.result.current.playNext());
}

export async function cycleModeTo(
  player: RenderedControls,
  mode: 'normal' | 'shuffle' | 'repeat',
): Promise<void> {
  act(() => player.result.current.cyclePlaybackMode());
  await waitFor(() => expect(player.result.current.playbackMode).toBe(mode));
}
