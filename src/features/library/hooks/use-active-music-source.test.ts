import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { MusicSource } from '@/features/library/library.types';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import * as availableSourcesHook from './use-available-sources';

let available: readonly MusicSource[] = [];
let isResolving = false;
let storedSource: MusicSource | null = null;
let loadError: Error | null = null;
let saveError: Error | null = null;
let loadCalls = 0;

await mockModuleForFile('@/features/library/active-source.store', () => ({
  loadActiveSource: async (): Promise<MusicSource | null> => {
    loadCalls += 1;
    if (loadError !== null) throw loadError;
    return storedSource;
  },
  saveActiveSource: async (source: MusicSource): Promise<void> => {
    if (saveError !== null) throw saveError;
    storedSource = source;
  },
}));

const useAvailableSourcesSpy = spyOn(
  availableSourcesHook,
  'useAvailableSources',
).mockImplementation(() => ({ available, isResolving }));

const { useActiveMusicSource } = await import('./use-active-music-source');

afterAll(() => {
  useAvailableSourcesSpy.mockRestore();
});

beforeEach(() => {
  available = ['local', 'jellyfin'];
  isResolving = false;
  storedSource = 'local';
  loadError = null;
  saveError = null;
  loadCalls = 0;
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

  it('waits for source availability to resolve before restoring a selection', async () => {
    // Given source availability is still being checked
    isResolving = true;
    const { result, rerender } = renderHook(() => useActiveMusicSource());
    await act(async () => {
      await Promise.resolve();
    });

    // When source availability finishes resolving
    expect(result.current.activeSource).toBeNull();
    expect(loadCalls).toBe(0);
    isResolving = false;
    rerender();
    await waitFor(() => expect(result.current.activeSource).toBe('local'));

    // Then the saved source is restored once
    expect(loadCalls).toBe(1);
  });

  it('falls back to the first available source when restoring fails', async () => {
    // Given persisted source storage rejects its read
    loadError = new Error('storage failed');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When the hook restores its active source
    const { result } = renderHook(() => useActiveMusicSource());
    await waitFor(() => expect(result.current.activeSource).toBe('local'));

    // Then playback can still use an available source
    expect(warning).toHaveBeenCalledWith('Failed to load the active source', loadError);
    warning.mockRestore();
  });

  it('keeps the selected source active when saving its preference fails', async () => {
    // Given the saved source preference cannot be written
    saveError = new Error('storage failed');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = renderHook(() => useActiveMusicSource());
    await waitFor(() => expect(result.current.activeSource).toBe('local'));

    // When the user selects an available remote source
    act(() => result.current.selectSource('jellyfin'));
    await waitFor(() => expect(warning).toHaveBeenCalled());

    // Then the current session uses the choice and reports the storage error
    expect(result.current.activeSource).toBe('jellyfin');
    expect(storedSource).toBe('local');
    expect(warning).toHaveBeenCalledWith('Failed to save the active source', saveError);
    warning.mockRestore();
  });
});
