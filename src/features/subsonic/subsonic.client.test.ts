import { afterEach, describe, expect, it } from 'bun:test';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import { createAuth, fetchScanCount, fetchSongs, ping } from './subsonic.client';

const originalFetch = globalThis.fetch;
let requestedUrl = '';

function makeConnection(): SubsonicConnection {
  return {
    serverUrl: 'https://sonic.example.com',
    username: 'ana',
    salt: 'salt-1',
    token: 'token-1',
  };
}

function respondWith(response: Response): void {
  globalThis.fetch = Object.assign(async () => response, {
    preconnect: originalFetch.preconnect,
  });
}

function rejectWith(error: Error): void {
  globalThis.fetch = Object.assign(
    async () => {
      throw error;
    },
    { preconnect: originalFetch.preconnect },
  );
}

function respondWithCapturedUrl(response: Response): void {
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrl = input.toString();
      return response;
    },
    { preconnect: originalFetch.preconnect },
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedUrl = '';
});

describe('createAuth', () => {
  it('creates a salt and token through the crypto boundary', async () => {
    // Given the test crypto boundary returns deterministic bytes

    // When credentials are prepared
    const auth = await createAuth('secret');

    // Then the generated salt and token are returned
    expect(auth).toEqual({ salt: '0000000000000000', token: '00000000000000000000000000000000' });
  });
});

describe('ping', () => {
  it('returns success when the server reports ok', async () => {
    // Given a successful ping response
    respondWith(
      new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }), { status: 200 }),
    );

    // When the server is pinged
    const result = await ping('https://sonic.example.com', {
      username: 'ana',
      salt: 'salt-1',
      token: 'token-1',
    });

    // Then the ping succeeds
    expect(result).toEqual({ ok: true, value: true });
  });

  it('reports a login failure for a failed HTTP response', async () => {
    // Given the server rejects the ping request
    respondWith(new Response('', { status: 401 }));

    // When the server is pinged
    const result = await ping('https://sonic.example.com', {
      username: 'ana',
      salt: 'salt-1',
      token: 'token-1',
    });

    // Then the login error is returned
    expect(result).toEqual({
      ok: false,
      error: 'Login failed. Check the server URL and your credentials.',
    });
  });

  it('reports an unreachable server when ping fails', async () => {
    // Given the ping request rejects
    rejectWith(new Error('network down'));

    // When the server is pinged
    const result = await ping('https://sonic.example.com', {
      username: 'ana',
      salt: 'salt-1',
      token: 'token-1',
    });

    // Then the shared unreachable message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unreachable });
  });
});

describe('fetchScanCount', () => {
  it('returns the scan count from a successful response', async () => {
    // Given a successful scan-status response
    respondWith(
      new Response(JSON.stringify({ 'subsonic-response': { scanStatus: { count: 1234 } } }), {
        status: 200,
      }),
    );

    // When the scan count is fetched
    const result = await fetchScanCount(makeConnection());

    // Then the count is returned
    expect(result).toEqual({ ok: true, value: 1234 });
  });

  it('reports an invalid session for a failed scan-status response', async () => {
    // Given the saved session is rejected
    respondWith(new Response('', { status: 401 }));

    // When the scan count is fetched
    const result = await fetchScanCount(makeConnection());

    // Then the invalid-session message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidSession });
  });

  it('reports an unreachable server when the scan-status request fails', async () => {
    // Given the scan-status request rejects
    rejectWith(new Error('network down'));

    // When the scan count is fetched
    const result = await fetchScanCount(makeConnection());

    // Then the shared unreachable message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unreachable });
  });
});

describe('fetchSongs', () => {
  it('returns parsed tracks from a successful response', async () => {
    // Given a successful search response
    respondWith(
      new Response(
        JSON.stringify({
          'subsonic-response': {
            searchResult3: { song: [{ id: 'song-1', title: 'Song One', duration: 120 }] },
          },
        }),
        { status: 200 },
      ),
    );

    // When a page of songs is fetched
    const result = await fetchSongs(makeConnection(), { offset: 0, limit: 50 });

    // Then the page contains the parsed song
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((track) => track.id)).toEqual(['song-1']);
  });

  it('sends the trimmed search query to Subsonic', async () => {
    // Given Subsonic returns an empty search result
    respondWithCapturedUrl(
      new Response(JSON.stringify({ 'subsonic-response': { searchResult3: {} } }), {
        status: 200,
      }),
    );

    // When a page is requested with a search query
    await fetchSongs(makeConnection(), { offset: 0, limit: 50, query: '  night drive  ' });

    // Then Subsonic receives the trimmed query
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('query')).toBe('night drive');
  });

  it('reports an invalid session for a failed search response', async () => {
    // Given the saved session is rejected
    respondWith(new Response('', { status: 401 }));

    // When a page of songs is fetched
    const result = await fetchSongs(makeConnection(), { offset: 0, limit: 50 });

    // Then the invalid-session message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidSession });
  });

  it('reports an unreachable server when the search request fails', async () => {
    // Given the search request rejects
    rejectWith(new Error('network down'));

    // When a page of songs is fetched
    const result = await fetchSongs(makeConnection(), { offset: 0, limit: 50 });

    // Then the shared unreachable message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unreachable });
  });
});
