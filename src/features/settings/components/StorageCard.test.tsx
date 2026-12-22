import { beforeEach, describe, expect, it } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import type { TrackCacheStats } from '@/lib/track-cache';

let stats: TrackCacheStats = { trackCount: 2, sizeBytes: 2 * 1024 * 1024 };
let clearCalls = 0;
let notifyStatsChanged = (): void => {};

await mockModuleForFile('@/lib/track-cache', () => ({
  cacheTrack: async () => null,
  cachedUri: () => null,
  clearTrackCache: () => {
    clearCalls += 1;
    stats = { trackCount: 0, sizeBytes: 0 };
    notifyStatsChanged();
  },
  getTrackCacheStats: () => stats,
  markCachedTrackActive: () => {},
  pruneCache: () => {},
  subscribeToTrackCache: (listener: () => void): (() => void) => {
    notifyStatsChanged = listener;
    return () => {};
  },
}));

await mockSecureStore();
const SecureStore = await import('expo-secure-store');
const { StorageCard } = await import('./StorageCard');

beforeEach(() => {
  stats = { trackCount: 2, sizeBytes: 2 * 1024 * 1024 };
  clearCalls = 0;
  notifyStatsChanged = () => {};
});

describe('StorageCard', () => {
  it('shows the cached track count and size', () => {
    // Given two cached tracks occupying two megabytes

    // When the storage card renders
    render(<StorageCard />);

    // Then the current cache is visible
    expect(screen.getByText('2 songs · 2.0 MB')).toBeTruthy();
  });

  it('clears the cache and has nothing left to clear', async () => {
    // Given cached tracks are visible in Settings
    render(<StorageCard />);

    // When the clear cache button is pressed
    fireEvent.click(screen.getByText('Clear cache'));

    // Then it is busy, then the cache is empty and the button is off
    expect(screen.getByText('Clearing…')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('0 songs · 0 B')).toBeTruthy());
    expect(clearCalls).toBe(1);
    const button = screen.getByRole('button', { name: 'Clear cache' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('refreshes when the cache changes outside Settings', () => {
    // Given Settings is showing the initial cache
    render(<StorageCard />);

    // When another part of the app reports a cache change
    stats = { trackCount: 3, sizeBytes: 3 * 1024 * 1024 };
    act(() => notifyStatsChanged());

    // Then Settings shows the newly calculated cache
    expect(screen.getByText('3 songs · 3.0 MB')).toBeTruthy();
  });

  it('saves a larger cache size', async () => {
    // Given the default cache size is in use
    render(<StorageCard />);
    await waitFor(() =>
      expect(screen.getByLabelText('64 MB').getAttribute('aria-checked')).toBe('true'),
    );

    // When the listener picks 1 GB
    fireEvent.click(screen.getByLabelText('1 GB'));

    // Then the choice is selected and remembered
    await waitFor(() =>
      expect(screen.getByLabelText('1 GB').getAttribute('aria-checked')).toBe('true'),
    );
    expect(await SecureStore.getItemAsync('player.cache-limit-bytes')).toBe('1073741824');
  });
});
