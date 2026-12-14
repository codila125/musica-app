import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { AppState, type AppStateStatus } from 'react-native';
import type { MusicSource } from '@/features/library/library.types';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

let audioPermission = true;
let audioPermissionError: Error | null = null;
const availableConnections = new Set<string>();
const connectionErrors = new Map<string, Error>();
let sourceAvailabilityListener: (() => void) | null = null;
let appStateListener: ((state: AppStateStatus) => void) | null = null;
let appStateRemoveCount = 0;

await mockModuleForFile('@/features/jellyfin/jellyfin.adapter', () => ({
  jellyfinAdapter: { storageKey: 'jellyfin.connection' },
}));

await mockModuleForFile('@/features/subsonic/subsonic.adapter', () => ({
  subsonicAdapter: { storageKey: 'subsonic.connection' },
}));

await mockModuleForFile('@/lib/media-library', () => ({
  getAudioPermission: async (): Promise<boolean> => {
    if (audioPermissionError !== null) throw audioPermissionError;
    return audioPermission;
  },
}));

await mockModuleForFile('@/lib/secure-credentials', () => ({
  loadConnection: async <Connection>(storageKey: string): Promise<Connection | null> => {
    const error = connectionErrors.get(storageKey);
    if (error) throw error;
    return availableConnections.has(storageKey) ? ({} as Connection) : null;
  },
}));

await mockModuleForFile('@/shared/source-availability-events', () => ({
  subscribeToSourceAvailability: (listener: () => void): (() => void) => {
    sourceAvailabilityListener = listener;
    return () => {
      sourceAvailabilityListener = null;
    };
  },
}));

const { useAvailableSources } = await import('./use-available-sources');
const appStateSpy = spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
  // RN 0.88 types the listener per event name; this spy only serves 'change'.
  appStateListener = listener as (state: AppStateStatus) => void;
  return {
    remove: () => {
      appStateRemoveCount += 1;
    },
  };
});

beforeEach(() => {
  audioPermission = true;
  audioPermissionError = null;
  availableConnections.clear();
  connectionErrors.clear();
  sourceAvailabilityListener = null;
  appStateListener = null;
  appStateRemoveCount = 0;
});

afterAll(() => {
  appStateSpy.mockRestore();
});

describe('useAvailableSources', () => {
  it('lists sources whose permission or connection is available', async () => {
    // Given local permission and a Subsonic connection are available
    audioPermission = true;
    availableConnections.add('subsonic.connection');

    // When source availability finishes resolving
    const { result } = renderHook(() => useAvailableSources());
    await waitFor(() => expect(result.current.isResolving).toBe(false));

    // Then the available sources are listed in canonical order
    expect(result.current.available).toEqual<readonly MusicSource[]>(['local', 'subsonic']);
  });

  it('treats a failed connection check as unavailable and logs the failure', async () => {
    // Given the Jellyfin connection check rejects
    const error = new Error('secure storage failed');
    connectionErrors.set('jellyfin.connection', error);
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When the available sources are resolved
    const { result } = renderHook(() => useAvailableSources());
    await waitFor(() => expect(result.current.isResolving).toBe(false));

    // Then local remains usable and the failed remote check is reported
    expect(result.current.available).toEqual(['local']);
    expect(warning).toHaveBeenCalledWith('Source availability check failed', error);
    warning.mockRestore();
  });

  it('refreshes when a source changes or the app becomes active', async () => {
    // Given the local library is the only available source
    const { result, unmount } = renderHook(() => useAvailableSources());
    await waitFor(() => expect(result.current.available).toEqual(['local']));

    // When connection changes and the source event notifies subscribers
    availableConnections.add('jellyfin.connection');
    act(() => sourceAvailabilityListener?.());
    await waitFor(() => expect(result.current.available).toEqual(['local', 'jellyfin']));

    // When another connection is added while the app is inactive
    availableConnections.add('subsonic.connection');
    act(() => appStateListener?.('active'));
    await waitFor(() =>
      expect(result.current.available).toEqual(['local', 'jellyfin', 'subsonic']),
    );
    unmount();

    // Then the app state listener is released with the hook
    expect(appStateRemoveCount).toBe(1);
  });
});
