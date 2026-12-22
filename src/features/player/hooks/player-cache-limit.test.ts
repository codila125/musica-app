import { describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { PlayerProvider } from '@/features/player/player-provider';
import { DEFAULT_CACHE_LIMIT_BYTES, saveCacheLimit } from '@/lib/cache-limit-preference';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import * as trackCache from '@/lib/track-cache';
import { usePlayer } from './use-player';

await mockSecureStore();

describe('cache size changes', () => {
  it('trims the cache as soon as a new size is chosen', async () => {
    // Given an open player
    const prune = spyOn(trackCache, 'pruneCache').mockImplementation(() => {});
    renderHook(() => usePlayer([], 'remote'), { wrapper: PlayerProvider });
    await act(async () => {});
    prune.mockClear();

    // When the listener picks another cache size
    await act(() => saveCacheLimit(DEFAULT_CACHE_LIMIT_BYTES * 4));

    // Then the cache is trimmed without waiting for the next song
    await waitFor(() => expect(prune).toHaveBeenCalled());
    prune.mockRestore();
  });
});
