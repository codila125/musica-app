import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import type { AudioAssetRecord } from '../library.types';

let permissionGranted = false;
let requestPermissionGranted = false;
let permissionError: Error | null = null;
let requestPermissionError: Error | null = null;
let assetError: Error | null = null;
let audioAssets: readonly AudioAssetRecord[] = [];

mock.module('@/lib/media-library', () => ({
  getAudioPermission: async (): Promise<boolean> => {
    if (permissionError !== null) throw permissionError;
    return permissionGranted;
  },
  requestAudioPermission: async (): Promise<boolean> => {
    if (requestPermissionError !== null) throw requestPermissionError;
    return requestPermissionGranted;
  },
  fetchAudioAssets: async (): Promise<readonly AudioAssetRecord[]> => {
    if (assetError !== null) throw assetError;
    return audioAssets;
  },
}));

const { useMusicLibrary } = await import('./use-music-library');

function makeAsset(id: string): AudioAssetRecord {
  return {
    id,
    uri: `file:///music/${id}.mp3`,
    filename: `${id}.mp3`,
    durationMs: 1000,
  };
}

beforeEach(() => {
  permissionGranted = false;
  requestPermissionGranted = false;
  permissionError = null;
  requestPermissionError = null;
  assetError = null;
  audioAssets = [];
});

afterEach(() => {
  permissionGranted = false;
});

describe('useMusicLibrary', () => {
  it('stays idle when initial permission is not granted', async () => {
    // Given the device has not granted local music permission
    permissionGranted = false;

    // When the hook checks access
    const { result } = renderHook(() => useMusicLibrary());
    await act(async () => {
      await Promise.resolve();
    });

    // Then the library remains idle until access is requested
    expect(result.current.state).toEqual({ status: 'idle' });
  });

  it('reports denied when the user declines requested permission', async () => {
    // Given the permission request is declined
    requestPermissionGranted = false;

    // When access is requested
    const { result } = renderHook(() => useMusicLibrary());
    await act(async () => {
      await result.current.requestAccess();
    });

    // Then the library reports denied access
    expect(result.current.state).toEqual({ status: 'denied' });
  });

  it('loads tracks when initial permission and scanning succeed', async () => {
    // Given permission is already granted and one asset is available
    permissionGranted = true;
    audioAssets = [makeAsset('one')];

    // When the hook checks access
    const { result } = renderHook(() => useMusicLibrary());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));

    // Then the scanned track is ready
    expect(result.current.state).toEqual({
      status: 'ready',
      tracks: [
        { id: 'one', uri: 'file:///music/one.mp3', title: 'one', durationMs: 1000, format: 'MP3' },
      ],
    });
  });

  it('reports an error when scanning fails', async () => {
    // Given permission is granted but the asset scan fails
    permissionGranted = true;
    assetError = new Error('scan failed');

    // When the hook checks access
    const { result } = renderHook(() => useMusicLibrary());
    await waitFor(() => expect(result.current.state.status).toBe('error'));

    // Then the user-facing scan error is shown
    expect(result.current.state).toEqual({
      status: 'error',
      message: 'Could not load local music. Try again.',
    });
  });

  it('reports an error when requesting permission fails', async () => {
    // Given the permission request throws
    requestPermissionError = new Error('permission failed');

    // When access is requested
    const { result } = renderHook(() => useMusicLibrary());
    await act(async () => {
      await result.current.requestAccess();
    });

    // Then the user-facing permission error is shown
    expect(result.current.state).toEqual({
      status: 'error',
      message: 'Could not load local music. Try again.',
    });
  });

  it('reports an error when the initial permission check fails', async () => {
    // Given the initial permission check throws
    permissionError = new Error('permission check failed');

    // When the hook checks access
    const { result } = renderHook(() => useMusicLibrary());
    await waitFor(() => expect(result.current.state.status).toBe('error'));

    // Then the user-facing permission error is shown
    expect(result.current.state).toEqual({
      status: 'error',
      message: 'Could not load local music. Try again.',
    });
  });
});
