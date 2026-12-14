import { afterAll, beforeEach, expect } from 'bun:test';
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
import { usePlayer } from './use-player';

export type PlayerWindowHarness = {
  /** The fake native playlist of the current test. */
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
    spies.useAudioPlaylist.mockImplementation(() => fake.playlist);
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
