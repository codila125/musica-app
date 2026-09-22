import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import type { AudioAssetRecord } from '@/features/library/library.types';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

let audioAssets: readonly AudioAssetRecord[] = [];
let audioAssetsError: Error | null = null;
let savedConnection: unknown = null;
let requestedAudioPages: Array<{ readonly offset?: number; readonly limit?: number }> = [];

type AudioPageOptions = {
  readonly offset?: number;
  readonly limit?: number;
};

mock.module('@/lib/media-library', () => ({
  fetchAudioAssets: async (
    options: AudioPageOptions = {},
  ): Promise<readonly AudioAssetRecord[]> => {
    if (audioAssetsError !== null) throw audioAssetsError;
    requestedAudioPages.push(options);
    const offset = options.offset ?? 0;
    const limit = options.limit ?? audioAssets.length;
    return audioAssets.slice(offset, offset + limit);
  },
}));

mock.module('@/lib/secure-credentials', () => ({
  loadConnection: async <C>(): Promise<C | null> => savedConnection as C | null,
}));

const { useTrackPages } = await import('./use-track-pages');

const originalFetch = globalThis.fetch;

function makeAsset(id: string): AudioAssetRecord {
  return {
    id,
    uri: `file:///music/${id}.mp3`,
    filename: `${id}.mp3`,
    durationMs: 1000,
  };
}

function makeAssets(count: number): readonly AudioAssetRecord[] {
  return Array.from({ length: count }, (_, index) => makeAsset(`track-${index + 1}`));
}

function makeJellyfinConnection(): JellyfinConnection {
  return {
    serverUrl: 'https://jf.example.com',
    userId: 'user-1',
    token: 'token-1',
    deviceId: 'device-1',
  };
}

beforeEach(() => {
  audioAssets = [];
  audioAssetsError = null;
  savedConnection = null;
  requestedAudioPages = [];
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('useTrackPages', () => {
  it('loads local assets into tracks', async () => {
    // Given a local library with two assets
    audioAssets = [makeAsset('one'), makeAsset('two')];

    // When local tracks are loaded
    const { result } = renderHook(() => useTrackPages('local'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then both assets are available as tracks
    expect(result.current.tracks.map((track) => track.id)).toEqual(['one', 'two']);
    expect(result.current.hasMore).toBe(false);
  });

  it('filters the local library when a search query is provided', async () => {
    // Given a local library with one matching asset
    audioAssets = [makeAsset('night-drive'), makeAsset('morning-walk')];

    // When the local source loads a search query
    const { result } = renderHook(() => useTrackPages('local', undefined, '  NIGHT  '));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then only the matching track is exposed
    expect(result.current.tracks.map((track) => track.id)).toEqual(['night-drive']);
  });

  it('appends the next local page and stops after a short page', async () => {
    // Given a local library with one full page and one remaining asset
    audioAssets = makeAssets(51);

    // When the first page is loaded and the next page is requested
    const { result } = renderHook(() => useTrackPages('local'));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));

    // Then all assets are present and there is no further page
    expect(result.current.tracks).toHaveLength(51);
    expect(result.current.hasMore).toBe(false);
  });

  it('requests each local page from the media library', async () => {
    // Given a local library with more than one page
    audioAssets = makeAssets(51);

    // When the first page and next page are loaded
    const { result } = renderHook(() => useTrackPages('local'));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));

    // Then each page uses the native query instead of a full-library cache
    expect(requestedAudioPages).toEqual([
      { offset: 0, limit: 50 },
      { offset: 50, limit: 50 },
    ]);
  });

  it('shows an error and recovers after retrying a failed local load', async () => {
    // Given the local asset scan fails
    audioAssetsError = new Error('scan failed');

    // When the hook loads the local source
    const { result } = renderHook(() => useTrackPages('local'));
    await waitFor(() => expect(result.current.error).toBe('Could not load tracks. Try again.'));

    // When the scan succeeds on retry
    audioAssetsError = null;
    audioAssets = [makeAsset('recovered')];
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.tracks).toHaveLength(1));

    // Then the recovered track is shown without an error
    expect(result.current.tracks[0]?.id).toBe('recovered');
    expect(result.current.error).toBeNull();
  });

  it('shows an error when a remote connection is missing', async () => {
    // Given no saved Jellyfin connection
    savedConnection = null;

    // When Jellyfin tracks are loaded
    const { result } = renderHook(() => useTrackPages('jellyfin'));
    await waitFor(() => expect(result.current.error).toBe('Could not load tracks. Try again.'));

    // Then no tracks are exposed
    expect(result.current.tracks).toEqual([]);
  });

  it('loads a remote page through the saved connection', async () => {
    // Given a saved Jellyfin connection and one remote item
    savedConnection = makeJellyfinConnection();
    globalThis.fetch = Object.assign(
      async () =>
        new Response(JSON.stringify({ Items: [{ Id: 'remote-1', Name: 'Remote One' }] }), {
          status: 200,
        }),
      { preconnect: originalFetch.preconnect },
    );

    // When Jellyfin tracks are loaded
    const { result } = renderHook(() => useTrackPages('jellyfin'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then the remote track is exposed
    expect(result.current.tracks.map((track) => track.id)).toEqual(['remote-1']);
  });

  it('forwards Jellyfin sorting to the server', async () => {
    // Given a saved Jellyfin connection and a request capture
    savedConnection = makeJellyfinConnection();
    let requestedUrl = '';
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        requestedUrl = input.toString();
        return new Response(JSON.stringify({ Items: [] }), { status: 200 });
      },
      { preconnect: originalFetch.preconnect },
    );

    // When Jellyfin tracks are loaded with latest-added sorting
    const { result } = renderHook(() =>
      useTrackPages('jellyfin', {
        sort: TrackSort.Date,
        direction: SortDirection.Descending,
      }),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then the server receives the requested sort instead of the client sorting the page
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('SortBy')).toBe('DateCreated');
    expect(query.get('SortOrder')).toBe('Descending');
  });

  it('forwards the search query to Jellyfin', async () => {
    // Given a saved Jellyfin connection and a request capture
    savedConnection = makeJellyfinConnection();
    let requestedUrl = '';
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        requestedUrl = input.toString();
        return new Response(JSON.stringify({ Items: [] }), { status: 200 });
      },
      { preconnect: originalFetch.preconnect },
    );

    // When the Jellyfin source loads a search query
    const { result } = renderHook(() => useTrackPages('jellyfin', undefined, 'night drive'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then the remote request contains the search term
    expect(new URL(requestedUrl).searchParams.get('SearchTerm')).toBe('night drive');
  });
});
