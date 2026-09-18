import { afterEach, describe, expect, it } from 'bun:test';

import { jellyfinAdapter } from './jellyfin.adapter';
import type { RemoteCredentials } from '@/shared/remote-source/remote-source.contract';

const originalFetch = globalThis.fetch;
const CREDENTIALS: RemoteCredentials = {
  serverUrl: 'https://jf.example.com/',
  username: 'ana',
  password: 'secret',
};

function respondInOrder(responses: readonly Response[]): void {
  let responseIndex = 0;
  globalThis.fetch = Object.assign(
    async () => {
      const response = responses[responseIndex];
      if (response === undefined) throw new Error('unexpected request');
      responseIndex += 1;
      return response;
    },
    { preconnect: originalFetch.preconnect },
  );
}

function makeConnectionResponse(count: number): Response {
  return new Response(JSON.stringify({ TotalRecordCount: count }), { status: 200 });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('jellyfinAdapter.connect', () => {
  it('returns a stored connection after authentication and count succeed', async () => {
    // Given Jellyfin accepts credentials and returns an audio count
    respondInOrder([
      new Response(JSON.stringify({ AccessToken: 'token-1', User: { Id: 'user-1' } }), {
        status: 200,
      }),
      makeConnectionResponse(42),
    ]);

    // When the adapter connects
    const result = await jellyfinAdapter.connect(CREDENTIALS);

    // Then the connection and count are returned
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.trackCount).toBe(42);
    expect(result.connection.serverUrl).toBe('https://jf.example.com');
  });

  it('returns the authentication error when login fails', async () => {
    // Given Jellyfin rejects the credentials
    respondInOrder([new Response('', { status: 401 })]);

    // When the adapter connects
    const result = await jellyfinAdapter.connect(CREDENTIALS);

    // Then the login error is returned without requesting the count
    expect(result).toEqual({ ok: false, error: 'Login failed. Check your username and password.' });
  });
});

describe('jellyfinAdapter.reconnect', () => {
  it('returns the refreshed count when the saved session is valid', async () => {
    // Given a saved connection whose session still works
    respondInOrder([makeConnectionResponse(7)]);

    // When the adapter reconnects
    const result = await jellyfinAdapter.reconnect({
      serverUrl: 'https://jf.example.com',
      userId: 'user-1',
      token: 'token-1',
      deviceId: 'device-1',
    });

    // Then the refreshed count is returned
    expect(result).toEqual({ ok: true, trackCount: 7 });
  });

  it('reports failure when the saved session is rejected', async () => {
    // Given a saved connection whose session is invalid
    respondInOrder([new Response('', { status: 401 })]);

    // When the adapter reconnects
    const result = await jellyfinAdapter.reconnect({
      serverUrl: 'https://jf.example.com',
      userId: 'user-1',
      token: 'token-1',
      deviceId: 'device-1',
    });

    // Then reconnect reports failure
    expect(result).toEqual({ ok: false });
  });
});

describe('jellyfinAdapter.fetchTracks', () => {
  it('returns tracks from a successful page response', async () => {
    // Given a page response containing one track
    respondInOrder([
      new Response(JSON.stringify({ Items: [{ Id: 'track-1', Name: 'Track One' }] }), {
        status: 200,
      }),
    ]);

    // When the adapter fetches a page
    const tracks = await jellyfinAdapter.fetchTracks(
      {
        serverUrl: 'https://jf.example.com',
        userId: 'user-1',
        token: 'token-1',
        deviceId: 'device-1',
      },
      { offset: 0, limit: 50 },
    );

    // Then the parsed track is returned
    expect(tracks.map((track) => track.id)).toEqual(['track-1']);
  });

  it('throws when the page request fails', async () => {
    // Given the page request returns a failed status
    respondInOrder([new Response('', { status: 401 })]);

    // When the adapter fetches a page
    const fetchTracks = jellyfinAdapter.fetchTracks(
      {
        serverUrl: 'https://jf.example.com',
        userId: 'user-1',
        token: 'token-1',
        deviceId: 'device-1',
      },
      { offset: 0, limit: 50 },
    );

    // Then the page error is raised for the hook boundary
    await expect(fetchTracks).rejects.toThrow('The saved session is no longer valid.');
  });
});
