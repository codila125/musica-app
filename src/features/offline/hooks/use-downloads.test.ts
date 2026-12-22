import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import {
  mockFileSystem,
  originalFetch,
  resetFileSystem,
  trackCache,
  trackCacheTestState,
} from '@/lib/track-cache.test-support';
import type { Track } from '@/shared/types/track';

await mockFileSystem();

const { downloadTrack, getDownloadedTracks } = trackCache;
const { useDownloads } = await import('./use-downloads');

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const TRACK: Track = {
  id: 'one',
  uri: 'https://example.com/one.mp3',
  title: 'One',
  durationMs: 1,
};

describe('useDownloads', () => {
  it('refreshes the downloaded list when a track is saved', async () => {
    // Given the hook is watching the offline cache
    resetFileSystem();
    const { result } = renderHook(() => useDownloads());

    // When a track is downloaded through the cache
    await act(async () => {
      await downloadTrack(TRACK);
    });

    // Then the hook exposes the saved track
    await waitFor(() => expect(result.current.downloadedTracks).toHaveLength(1));
    expect(result.current.isDownloaded(TRACK)).toBe(true);
  });

  it('skips a download request for an already saved track', async () => {
    // Given a track that is already stored for offline playback
    resetFileSystem();
    await downloadTrack(TRACK);
    const downloadCount = trackCacheTestState.downloadCalls;
    const { result } = renderHook(() => useDownloads());

    // When the hook receives another request for that track
    act(() => result.current.download(TRACK));

    // Then no duplicate file download starts
    expect(trackCacheTestState.downloadCalls).toBe(downloadCount);
    expect(result.current.isDownloading(TRACK)).toBe(false);
  });

  it('tracks a pending download and ignores duplicate requests', async () => {
    // Given the file download is held open
    resetFileSystem();
    trackCacheTestState.holdDownload = true;
    const { result } = renderHook(() => useDownloads());

    // When the same track is requested twice
    act(() => {
      result.current.download(TRACK);
      result.current.download(TRACK);
    });

    // Then the track remains pending with only one file request
    expect(result.current.isDownloading(TRACK)).toBe(true);
    expect(trackCacheTestState.downloadCalls).toBe(1);
    trackCacheTestState.holdDownload = false;
    trackCacheTestState.releaseDownload?.();
    await waitFor(() => expect(result.current.isDownloading(TRACK)).toBe(false));
  });

  it('clears the pending state and logs an unexpected download rejection', async () => {
    // Given the cache download function rejects unexpectedly
    resetFileSystem();
    const error = new Error('unexpected failure');
    const downloadSpy = spyOn(trackCache, 'downloadTrack').mockRejectedValue(error);
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const alert = spyOn(Alert, 'alert').mockImplementation(() => {});
    const { result } = renderHook(() => useDownloads());

    // When the hook requests the download
    act(() => result.current.download(TRACK));
    await waitFor(() => expect(result.current.isDownloading(TRACK)).toBe(false));

    // Then the failure is reported and the pending state is cleared
    expect(warning).toHaveBeenCalledWith(`Failed to download track ${TRACK.id}`, error);
    expect(alert).toHaveBeenCalledTimes(1);
    alert.mockRestore();
    downloadSpy.mockRestore();
    warning.mockRestore();
  });

  it('tells the listener when a download fails and downloads again on request', async () => {
    // Given a download that failed because the network was down
    resetFileSystem();
    trackCacheTestState.downloadError = new Error('network down');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const alert = spyOn(Alert, 'alert').mockImplementation(() => {});
    const { result } = renderHook(() => useDownloads());
    act(() => result.current.download(TRACK));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    const [title, message, buttons] = alert.mock.calls[0] ?? [];

    // When the network is back and the listener chooses to try again
    trackCacheTestState.downloadError = null;
    act(() => buttons?.find((button) => button.text === 'Try again')?.onPress?.());

    // Then the message named the song and the song is saved
    expect([title, message]).toEqual(['Downloads', 'Could not download “One”.']);
    await waitFor(() => expect(result.current.isDownloaded(TRACK)).toBe(true));
    alert.mockRestore();
    warning.mockRestore();
  });

  it('forwards track removal to the cache', async () => {
    // Given a track stored for offline playback
    resetFileSystem();
    await downloadTrack(TRACK);
    const { result } = renderHook(() => useDownloads());

    // When the track is removed
    act(() => result.current.remove(TRACK));

    // Then the track is removed from the saved downloads
    expect(getDownloadedTracks()).toEqual([]);
  });
});
