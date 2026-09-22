import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import type { MusicSource } from '../library.types';

let available: readonly MusicSource[] = [];
let isResolving = false;
let storedSource: MusicSource | null = null;

mock.module('./use-available-sources', () => ({
  useAvailableSources: () => ({ available, isResolving }),
}));

mock.module('../active-source.store', () => ({
  loadActiveSource: async (): Promise<MusicSource | null> => storedSource,
  saveActiveSource: async (source: MusicSource): Promise<void> => {
    storedSource = source;
  },
}));

const { useActiveMusicSource } = await import('./use-active-music-source');

beforeEach(() => {
  available = ['local', 'jellyfin'];
  isResolving = false;
  storedSource = 'local';
});

describe('useActiveMusicSource', () => {
  it('restores the persisted source and saves a new selection', async () => {
    // Given two available sources and a persisted local source
    const { result } = renderHook(() => useActiveMusicSource());
    await waitFor(() => expect(result.current.activeSource).toBe('local'));

    // When Jellyfin is selected
    act(() => result.current.selectSource('jellyfin'));

    // Then the new source is active and persisted
    expect(result.current.activeSource).toBe('jellyfin');
    expect(storedSource).toBe('jellyfin');
  });

  it('reloads the persisted source when the screen regains focus', async () => {
    // Given a focused screen using the local source
    let isFocused = true;
    const { result, rerender } = renderHook(() => useActiveMusicSource(isFocused));
    await waitFor(() => expect(result.current.activeSource).toBe('local'));

    // When Settings changes the saved source while Home is unfocused
    isFocused = false;
    storedSource = 'jellyfin';
    rerender();
    isFocused = true;
    rerender();

    // Then the newly saved source becomes active
    await waitFor(() => expect(result.current.activeSource).toBe('jellyfin'));
  });

  it('ignores a source that is not available', async () => {
    // Given only local music is available
    available = ['local'];
    const { result } = renderHook(() => useActiveMusicSource());
    await waitFor(() => expect(result.current.activeSource).toBe('local'));

    // When an unavailable remote source is requested
    act(() => result.current.selectSource('jellyfin'));

    // Then the active source and persisted choice stay unchanged
    expect(result.current.activeSource).toBe('local');
    expect(storedSource).toBe('local');
  });
});
