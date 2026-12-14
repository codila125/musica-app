import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { PlayerProvider } from '@/features/player/player-provider';
import { makeQueue } from '@/features/player/test-helpers';
import * as trackCache from '@/lib/track-cache';
import type { Track } from '@/shared/types/track';
import { usePlayer } from './use-player';

afterEach(() => {
  prefetch.mockRestore();
});
const prefetch = spyOn(trackCache, 'cacheTrack');

describe('player prefetch lifecycle', () => {
  it('cancels speculative transfers when the player unmounts', () => {
    // Given playback with two pending remote tracks
    const tracks = makeQueue(['current', 'next', 'last'], 'https://example.com/');
    prefetch.mockImplementation(() => new Promise(() => {}));
    const { result, unmount } = renderHook(() => usePlayer(tracks, 'remote'), {
      wrapper: PlayerProvider,
    });
    const current = tracks[0] as Track;
    act(() => result.current.toggleTrack(current));
    const options = prefetch.mock.calls[0]?.[1];

    // When the player is disposed
    unmount();

    // Then native transfers receive cancellation
    expect(options?.signal?.aborted).toBe(true);
  });
});
