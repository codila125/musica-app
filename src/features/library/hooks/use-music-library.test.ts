import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { silenceExpectedWarnings } from '@/lib/console.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

silenceExpectedWarnings();

let permissionGranted = false;
let requestPermissionGranted = false;
let permissionError: Error | null = null;
let requestPermissionError: Error | null = null;
let audioAssetFetchCount = 0;

await mockModuleForFile('@/lib/media-library', () => ({
  getAudioPermission: async (): Promise<boolean> => {
    if (permissionError !== null) throw permissionError;
    return permissionGranted;
  },
  requestAudioPermission: async (): Promise<boolean> => {
    if (requestPermissionError !== null) throw requestPermissionError;
    return requestPermissionGranted;
  },
  fetchAudioAssets: async (): Promise<readonly []> => {
    audioAssetFetchCount += 1;
    return [];
  },
}));

const { useMusicLibrary } = await import('./use-music-library');

beforeEach(() => {
  permissionGranted = false;
  requestPermissionGranted = false;
  permissionError = null;
  requestPermissionError = null;
  audioAssetFetchCount = 0;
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

  it('reports ready without loading assets when permission already exists', async () => {
    // Given local music access is already granted
    permissionGranted = true;

    // When the hook checks access
    const { result } = renderHook(() => useMusicLibrary());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));

    // Then it reports access without scanning and retaining the library
    expect(result.current.state).toEqual({ status: 'ready' });
    expect(audioAssetFetchCount).toBe(0);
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
      message: 'Could not check local music access. Try again.',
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
      message: 'Could not check local music access. Try again.',
    });
  });
});
