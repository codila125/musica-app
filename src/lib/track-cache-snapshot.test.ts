import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { AppState, type AppStateStatus } from 'react-native';
import type { Track } from '@/shared/types/track';
import {
  FakeFile,
  mockFileSystem,
  originalFetch,
  resetFileSystem,
  trackCache,
} from './track-cache.test-support';

await mockFileSystem();

const { useDownloads } = await import('@/features/offline/hooks/use-downloads');
const TRACK: Track = {
  id: 'snapshot',
  uri: 'https://example.com/song',
  title: 'Song',
  durationMs: 1,
  lyrics: 'Lyrics',
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('download snapshots', () => {
  it('reconciles missing files once when the app returns to the foreground', async () => {
    // Given a saved file and a screen observing app lifecycle changes
    resetFileSystem();
    const uri = await trackCache.downloadTrack(TRACK);
    let handleChange: ((state: AppStateStatus) => void) | undefined;
    const subscription = spyOn(AppState, 'addEventListener').mockImplementation(
      (_type, listener) => {
        // RN 0.88 types the listener per event name; this spy only serves 'change'.
        handleChange = listener as (state: AppStateStatus) => void;
        return { remove: () => {} };
      },
    );
    const { result, unmount } = renderHook(() => useDownloads());
    new FakeFile(uri ?? '').delete();

    // When the app returns to the foreground
    act(() => handleChange?.('active'));

    // Then unavailable downloads disappear from the shared snapshot
    expect(result.current.downloadedTracks).toEqual([]);
    unmount();
    subscription.mockRestore();
  });

  it('shares one snapshot across screens without rereading the manifest on updates', async () => {
    // Given two screens subscribed to the same offline library
    resetFileSystem();
    const first = renderHook(() => useDownloads());
    const second = renderHook(() => useDownloads());
    const reads = spyOn(FakeFile.prototype, 'textSync');

    // When a download completes
    await act(async () => {
      await trackCache.downloadTrack(TRACK);
    });

    // Then both screens receive the same saved snapshot without repeated disk reads
    expect(first.result.current.downloadedTracks).toBe(second.result.current.downloadedTracks);
    expect(first.result.current.downloadedTracks).toMatchObject([TRACK]);
    expect(reads).not.toHaveBeenCalled();
    reads.mockRestore();
  });
});
