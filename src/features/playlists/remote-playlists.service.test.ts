import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import type { PlaylistSummary } from '@/shared/types/playlist';

const connections: Readonly<Record<string, JellyfinConnection | SubsonicConnection>> = {
  'jellyfin.connection': {
    serverUrl: 'https://jf.example.com',
    userId: 'user-1',
    token: 'token-1',
    deviceId: 'device-1',
  },
  'subsonic.connection': {
    serverUrl: 'https://sonic.example.com',
    username: 'ana',
    salt: 'salt-1',
    token: 'token-1',
  },
};

await mockModuleForFile('@/lib/secure-credentials', () => ({
  loadConnection: async (key: string) => connections[key] ?? null,
}));

import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';

const {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  fetchFavoriteTrackIds,
  fetchPlaylistTracks,
  fetchPlaylists,
  setTrackFavorite,
} = await import('./remote-playlists.service');

const originalFetch = globalThis.fetch;
let requestedUrl = '';
let requestedUrls: string[] = [];
let responsePayloads: readonly unknown[] = [];
let responseIndex = 0;

function respondWith(...payloads: readonly unknown[]): void {
  responsePayloads = payloads;
  responseIndex = 0;
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrl = input.toString();
      requestedUrls.push(requestedUrl);
      const payload =
        responsePayloads[responseIndex] ?? responsePayloads[responsePayloads.length - 1] ?? {};
      responseIndex += 1;
      return new Response(JSON.stringify(payload), { status: 200 });
    },
    { preconnect: originalFetch.preconnect },
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedUrl = '';
  requestedUrls = [];
  responsePayloads = [];
  responseIndex = 0;
  notifySourceAvailabilityChanged();
});

describe('fetchPlaylists', () => {
  it('loads Jellyfin playlists for the selected source', async () => {
    // Given the active source is Jellyfin
    respondWith({ Items: [{ Id: 'p1', Name: 'Road trip', ChildCount: 4 }] });

    // When its playlists are loaded
    const playlists: readonly PlaylistSummary[] = await fetchPlaylists('jellyfin');

    // Then the Jellyfin server playlist is returned
    expect(playlists.map((playlist) => playlist.id)).toEqual(['p1']);
    expect(new URL(requestedUrl).hostname).toBe('jf.example.com');
  });

  it('loads Subsonic playlists for the selected source', async () => {
    // Given the active source is Subsonic
    respondWith({
      'subsonic-response': {
        status: 'ok',
        playlists: { playlist: [{ id: 'p2', name: 'Quiet', songCount: 2 }] },
      },
    });

    // When its playlists are loaded
    const playlists = await fetchPlaylists('subsonic');

    // Then the Subsonic server playlist is returned
    expect(playlists.map((playlist) => playlist.id)).toEqual(['p2']);
    expect(new URL(requestedUrl).hostname).toBe('sonic.example.com');
  });

  it('reuses a fresh playlist response instead of requesting it again', async () => {
    // Given the server returns one playlist
    respondWith({ Items: [{ Id: 'p1', Name: 'Road trip', ChildCount: 4 }] });

    // When playlists are loaded twice within the cache lifetime
    const first = await fetchPlaylists('jellyfin');
    const second = await fetchPlaylists('jellyfin');

    // Then both reads use the same response and only one server request runs
    expect(first).toEqual(second);
    expect(requestedUrls).toHaveLength(1);
  });

  it('clears cached responses when remote source availability changes', async () => {
    // Given a cached playlist response
    respondWith(
      { Items: [{ Id: 'p1', Name: 'Old', ChildCount: 1 }] },
      { Items: [{ Id: 'p2', Name: 'New', ChildCount: 1 }] },
    );
    await fetchPlaylists('jellyfin');

    // When the remote connection changes
    notifySourceAvailabilityChanged();
    const playlists = await fetchPlaylists('jellyfin');

    // Then the cache is bypassed and the new connection data is loaded
    expect(playlists.map((playlist) => playlist.id)).toEqual(['p2']);
    expect(requestedUrls).toHaveLength(2);
  });

  it('coalesces simultaneous playlist loads into one server request', async () => {
    // Given two screens request the same playlist list at once
    const resolveFetches: Array<(response: Response) => void> = [];
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        requestedUrl = input.toString();
        requestedUrls.push(requestedUrl);
        return await new Promise<Response>((resolve) => {
          resolveFetches.push(resolve);
        });
      },
      { preconnect: originalFetch.preconnect },
    );

    // When both requests start before either response arrives
    const firstRequest = fetchPlaylists('jellyfin');
    const secondRequest = fetchPlaylists('jellyfin');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const createResponse = (): Response =>
      new Response(JSON.stringify({ Items: [{ Id: 'p1', Name: 'Road trip', ChildCount: 4 }] }), {
        status: 200,
      });
    resolveFetches[0]?.(createResponse());
    resolveFetches[1]?.(createResponse());
    const [first, second] = await Promise.all([firstRequest, secondRequest]);

    // Then the shared result serves both screens with one request
    expect(first).toEqual(second);
    expect(requestedUrls).toHaveLength(1);
  });

  it('refreshes cached playlists after a successful playlist mutation', async () => {
    // Given a cached list and a successful create response
    respondWith(
      { Items: [{ Id: 'p1', Name: 'Road trip', ChildCount: 4 }] },
      {},
      {
        Items: [
          { Id: 'p1', Name: 'Road trip', ChildCount: 4 },
          { Id: 'p2', Name: 'New' },
        ],
      },
    );
    await fetchPlaylists('jellyfin');

    // When a playlist is created and the list is fetched again
    await createPlaylist('jellyfin', 'New');
    const playlists = await fetchPlaylists('jellyfin');

    // Then the updated response is fetched from the server
    expect(playlists.map((playlist) => playlist.id)).toEqual(['p1', 'p2']);
    expect(requestedUrls).toHaveLength(3);
  });

  it('refreshes cached playlists after deleting one from Jellyfin', async () => {
    // Given a cached Jellyfin playlist list
    respondWith({ Items: [{ Id: 'p1', Name: 'Road trip', ChildCount: 1 }] }, {}, { Items: [] });
    await fetchPlaylists('jellyfin');

    // When a playlist is deleted and the list is fetched again
    await deletePlaylist('jellyfin', 'p1');
    const playlists = await fetchPlaylists('jellyfin');

    // Then the deleted playlist no longer appears in the refreshed list
    expect(playlists).toEqual([]);
    expect(requestedUrls.map((url) => new URL(url).pathname)).toEqual([
      '/Items',
      '/Items/p1',
      '/Items',
    ]);
  });

  it('deletes a Subsonic playlist through the selected source', async () => {
    // Given the Subsonic server accepts playlist deletion
    respondWith({ 'subsonic-response': { status: 'ok' } });

    // When a playlist is deleted from Subsonic
    await deletePlaylist('subsonic', 'p2');

    // Then the request targets that playlist on the Subsonic server
    expect(new URL(requestedUrl).hostname).toBe('sonic.example.com');
    expect(new URL(requestedUrl).pathname).toBe('/rest/deletePlaylist.view');
    expect(new URL(requestedUrl).searchParams.get('id')).toBe('p2');
  });

  it('refreshes cached playlist tracks after a successful track mutation', async () => {
    // Given a cached playlist with one track
    respondWith(
      { Items: [{ Id: 'track-1', Name: 'One' }] },
      {},
      {
        Items: [
          { Id: 'track-1', Name: 'One' },
          { Id: 'track-2', Name: 'Two' },
        ],
      },
    );
    await fetchPlaylistTracks('jellyfin', 'p1');

    // When a track is added and the playlist is fetched again
    await addTrackToPlaylist('jellyfin', 'p1', 'track-2');
    const tracks = await fetchPlaylistTracks('jellyfin', 'p1');

    // Then the updated playlist contents are requested
    expect(tracks.map((track) => track.id)).toEqual(['track-1', 'track-2']);
    expect(requestedUrls).toHaveLength(3);
  });

  it('refreshes cached favorite ids after a successful favorite mutation', async () => {
    // Given the server has no favorites cached
    respondWith({ Items: [] }, {}, { Items: [{ Id: 'track-1', Name: 'One' }] });
    await fetchFavoriteTrackIds('jellyfin');

    // When a track is favorited and favorite ids are fetched again
    await setTrackFavorite('jellyfin', 'track-1', true);
    const favoriteIds = await fetchFavoriteTrackIds('jellyfin');

    // Then the updated favorite id is requested from the server
    expect(favoriteIds).toEqual(['track-1']);
    expect(requestedUrls).toHaveLength(3);
  });

  it('expires cached playlists so server changes eventually appear', async () => {
    // Given a response cached at a controlled time
    const now = spyOn(Date, 'now').mockReturnValue(0);
    respondWith(
      { Items: [{ Id: 'p1', Name: 'Old', ChildCount: 1 }] },
      { Items: [{ Id: 'p2', Name: 'New', ChildCount: 1 }] },
    );
    try {
      await fetchPlaylists('jellyfin');

      // When the cache lifetime has elapsed
      now.mockReturnValue(30_001);
      const playlists = await fetchPlaylists('jellyfin');

      // Then the new server response replaces the expired one
      expect(playlists.map((playlist) => playlist.id)).toEqual(['p2']);
      expect(requestedUrls).toHaveLength(2);
    } finally {
      now.mockRestore();
    }
  });
});
