import { afterEach, describe, expect, it, mock } from 'bun:test';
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

mock.module('@/lib/secure-credentials', () => ({
  loadConnection: async (key: string) => connections[key] ?? null,
}));

const { fetchPlaylists } = await import('./remote-playlists.service');

const originalFetch = globalThis.fetch;
let requestedUrl = '';

function respondWith(payload: unknown): void {
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrl = input.toString();
      return new Response(JSON.stringify(payload), { status: 200 });
    },
    { preconnect: originalFetch.preconnect },
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedUrl = '';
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
});
