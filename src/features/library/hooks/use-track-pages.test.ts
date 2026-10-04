import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import type { AudioAssetRecord, MusicSource } from '@/features/library/library.types';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

let audioAssets: readonly AudioAssetRecord[] = [];
let audioAssetsError: Error | null = null;
let savedConnection: unknown = null;
let requestedAudioPages: Array<{ readonly offset?: number; readonly limit?: number }> = [];
let pendingAudioPageOffset: number | null = null;
let releasePendingAudioPage: (() => void) | null = null;

type AudioPageOptions = {
  readonly offset?: number;
  readonly limit?: number;
};

mock.module('@/lib/media-library', () => ({
  fetchAudioAssetsByIds: async (ids: readonly string[]) =>
    audioAssets.filter((asset) => ids.includes(asset.id)),
  fetchAudioAssetMetadata: async (options: AudioPageOptions = {}) => {
    requestedAudioPages.push(options);
    if (options.offset === pendingAudioPageOffset)
      await new Promise<void>((resolve) => {
        releasePendingAudioPage = resolve;
      });
    return audioAssets.slice(
      options.offset ?? 0,
      (options.offset ?? 0) + (options.limit ?? audioAssets.length),
    );
  },
  fetchAudioAssets: async (
    options: AudioPageOptions = {},
  ): Promise<readonly AudioAssetRecord[]> => {
    if (audioAssetsError !== null) throw audioAssetsError;
    requestedAudioPages.push(options);
    if (options.offset === pendingAudioPageOffset) {
      await new Promise<void>((resolve) => {
        releasePendingAudioPage = resolve;
      });
    }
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

function makeSubsonicConnection(): SubsonicConnection {
  return {
    serverUrl: 'https://sonic.example.com',
    username: 'user-1',
    salt: 'salt-1',
    token: 'token-1',
  };
}

beforeEach(() => {
  audioAssets = [];
  audioAssetsError = null;
  savedConnection = null;
  requestedAudioPages = [];
  pendingAudioPageOffset = null;
  releasePendingAudioPage = null;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('useTrackPages', () => {
  it('stops scanning a local search when the screen unmounts', async () => {
    // Given a delayed search through a large local library
    audioAssets = makeAssets(151);
    pendingAudioPageOffset = 0;
    const { unmount } = renderHook(() => useTrackPages('local', undefined, 'missing'));

    // When the screen closes before the native page finishes
    unmount();
    await act(async () => releasePendingAudioPage?.());

    // Then no further pages are requested
    expect(requestedAudioPages).toEqual([{ offset: 0, limit: 50 }]);
  });

  it('stops scanning an obsolete local search when the query changes', async () => {
    // Given a large library and a delayed search with no matches
    audioAssets = makeAssets(151);
    pendingAudioPageOffset = 0;
    let query = 'missing';
    const { result, rerender } = renderHook(() => useTrackPages('local', undefined, query));

    // When the user clears the query before the old scan finishes
    pendingAudioPageOffset = null;
    query = '';
    rerender();
    await waitFor(() => expect(result.current.tracks).toHaveLength(50));
    await act(async () => releasePendingAudioPage?.());

    // Then the abandoned search requests no additional native pages
    expect(requestedAudioPages).toEqual([
      { offset: 0, limit: 50 },
      { offset: 0, limit: 50 },
    ]);
    expect(result.current.tracks).toHaveLength(50);
  });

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

  it('stays idle when no music source is selected', async () => {
    // Given the library has no active source

    // When the page hook starts
    const { result } = renderHook(() => useTrackPages(null));
    await act(async () => {
      await Promise.resolve();
    });

    // Then it does not request tracks or show a loading state
    expect(result.current.tracks).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(requestedAudioPages).toEqual([]);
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

  it('loads local search results in native pages', async () => {
    // Given a local library with more than one page of matching assets
    audioAssets = makeAssets(51);

    // When the first and second search result pages are loaded
    const { result } = renderHook(() => useTrackPages('local', undefined, 'track'));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    expect(requestedAudioPages).toEqual([{ offset: 0, limit: 50 }]);
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));

    // Then only the next native page is scanned and all matching tracks appear
    expect(requestedAudioPages).toEqual([
      { offset: 0, limit: 50 },
      { offset: 50, limit: 50 },
    ]);
    expect(result.current.tracks.map((track) => track.id)).toEqual(
      makeAssets(51).map((track) => track.id),
    );
  });

  it('searches later local pages when the first page has no matches', async () => {
    // Given a matching local asset after a full page of nonmatching assets
    audioAssets = makeAssets(51);

    // When that track is searched for
    const { result } = renderHook(() => useTrackPages('local', undefined, 'track-51'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then the later native page is scanned and the match is returned
    expect(requestedAudioPages).toEqual([
      { offset: 0, limit: 50 },
      { offset: 50, limit: 50 },
    ]);
    expect(result.current.tracks.map((track) => track.id)).toEqual(['track-51']);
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

  it('does not start another page request while one is still loading', async () => {
    // Given a full first page and a delayed second page
    audioAssets = makeAssets(51);
    const { result } = renderHook(() => useTrackPages('local'));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    pendingAudioPageOffset = 50;

    // When the next page is requested twice before the first request resolves
    act(() => {
      result.current.loadMore();
      result.current.loadMore();
    });

    // Then only one next-page request is active
    expect(requestedAudioPages).toEqual([
      { offset: 0, limit: 50 },
      { offset: 50, limit: 50 },
    ]);
    expect(result.current.isLoadingMore).toBe(true);

    releasePendingAudioPage?.();
    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));
  });

  it('clears a pagination error and reloads the first page after retry', async () => {
    // Given the first local page is full and the next page request fails
    audioAssets = makeAssets(51);
    const { result } = renderHook(() => useTrackPages('local'));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    audioAssetsError = new Error('second page failed');

    // When the next page fails and the user retries
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.error).toBe('Could not load tracks. Try again.'));
    expect(result.current.isLoadingMore).toBe(false);
    audioAssetsError = null;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.hasMore).toBe(true));

    // Then the initial page is loaded again without the old error
    expect(result.current.tracks).toHaveLength(50);
    expect(result.current.error).toBeNull();
  });

  it('ignores a local page that resolves after the source changes', async () => {
    // Given a local request held while a source change is pending
    audioAssets = [makeAsset('stale-local')];
    pendingAudioPageOffset = 0;
    let activeSource: MusicSource | null = 'local';
    const { result, rerender } = renderHook(() => useTrackPages(activeSource));

    // When the hook switches to Jellyfin and the earlier local page resolves
    savedConnection = makeJellyfinConnection();
    globalThis.fetch = Object.assign(
      async () =>
        new Response(
          JSON.stringify({ Items: [{ Id: 'current-remote', Name: 'Current Remote' }] }),
          {
            status: 200,
          },
        ),
      { preconnect: originalFetch.preconnect },
    );
    activeSource = 'jellyfin';
    rerender();
    await waitFor(() => expect(result.current.tracks[0]?.id).toBe('current-remote'));
    pendingAudioPageOffset = null;
    releasePendingAudioPage?.();
    await act(async () => {
      await Promise.resolve();
    });

    // Then the stale local page cannot replace the current source tracks
    expect(result.current.tracks.map((track) => track.id)).toEqual(['current-remote']);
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

  it('loads a remote page through the saved Subsonic connection', async () => {
    // Given a saved Subsonic connection and one remote song
    savedConnection = makeSubsonicConnection();
    globalThis.fetch = Object.assign(
      async () =>
        new Response(
          JSON.stringify({
            'subsonic-response': {
              searchResult3: { song: [{ id: 'song-1', title: 'Song One', duration: 120 }] },
            },
          }),
          { status: 200 },
        ),
      { preconnect: originalFetch.preconnect },
    );

    // When Subsonic tracks are loaded
    const { result } = renderHook(() => useTrackPages('subsonic'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Then the remote song is exposed as a track
    expect(result.current.tracks.map((track) => track.id)).toEqual(['song-1']);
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

describe('remote request cancellation', () => {
  it('aborts the previous HTTP request when the search changes', async () => {
    // Given a pending Jellyfin search
    savedConnection = makeJellyfinConnection();
    let firstSignal: AbortSignal | null | undefined;
    globalThis.fetch = Object.assign(
      async (_input: RequestInfo | URL, options?: RequestInit) => {
        firstSignal ??= options?.signal;
        return new Promise<Response>(() => {});
      },
      { preconnect: originalFetch.preconnect },
    );
    const { rerender, unmount } = renderHook(
      ({ query }) => useTrackPages('jellyfin', undefined, query),
      { initialProps: { query: 'first' } },
    );
    await waitFor(() => expect(firstSignal).toBeDefined());

    // When a new search replaces it
    rerender({ query: 'second' });
    const wasAborted = firstSignal?.aborted;
    unmount();

    // Then the old request stops consuming server resources
    expect(wasAborted).toBe(true);
  });
});
