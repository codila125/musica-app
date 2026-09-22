import { afterEach, describe, expect, it } from 'bun:test';
import { SortDirection, TrackSort } from '@/features/home/sort.service';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import { authenticate, fetchAudioCount, fetchItems } from './jellyfin.client';

const originalFetch = globalThis.fetch;
let requestedUrl = '';

function makeConnection(): JellyfinConnection {
  return {
    serverUrl: 'https://jf.example.com',
    userId: 'user-1',
    token: 'token-1',
    deviceId: 'device-1',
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

describe('authenticate', () => {
  it('returns the session from a successful response', async () => {
    // Given a valid Jellyfin authentication response
    respondWith(
      new Response(JSON.stringify({ AccessToken: 'token-9', User: { Id: 'user-9' } }), {
        status: 200,
      }),
    );

    // When authenticating with credentials
    const result = await authenticate(
      { serverUrl: 'https://jf.example.com', username: 'ana', password: 'secret' },
      'device-9',
    );

    // Then the session details are returned
    expect(result).toEqual({ ok: true, value: { token: 'token-9', userId: 'user-9' } });
  });

  it('reports invalid credentials for an unauthorized response', async () => {
    // Given Jellyfin rejects the credentials
    respondWith(new Response('', { status: 401 }));

    // When authentication is attempted
    const result = await authenticate(
      { serverUrl: 'https://jf.example.com', username: 'ana', password: 'wrong' },
      'device-9',
    );

    // Then the credentials error is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidCredentials });
  });

  it('reports the server status for a non-authentication failure', async () => {
    // Given Jellyfin returns an unexpected server status
    respondWith(new Response('', { status: 500 }));

    // When authentication is attempted
    const result = await authenticate(
      { serverUrl: 'https://jf.example.com', username: 'ana', password: 'secret' },
      'device-9',
    );

    // Then the status-specific server error is returned
    expect(result).toEqual({ ok: false, error: 'Server returned 500. Check the server URL.' });
  });

  it('reports an unreachable server when the request fails', async () => {
    // Given the network request rejects
    rejectWith(new Error('network down'));

    // When authentication is attempted
    const result = await authenticate(
      { serverUrl: 'https://jf.example.com', username: 'ana', password: 'secret' },
      'device-9',
    );

    // Then the shared unreachable message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unreachable });
  });
});

describe('fetchAudioCount', () => {
  it('returns the audio count from a successful response', async () => {
    // Given a successful count response
    respondWith(new Response(JSON.stringify({ TotalRecordCount: 42 }), { status: 200 }));

    // When the audio count is fetched
    const result = await fetchAudioCount(makeConnection());

    // Then the count is returned
    expect(result).toEqual({ ok: true, value: 42 });
  });

  it('reports an invalid session for a failed count response', async () => {
    // Given the saved session is rejected
    respondWith(new Response('', { status: 401 }));

    // When the audio count is fetched
    const result = await fetchAudioCount(makeConnection());

    // Then the invalid-session message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidSession });
  });

  it('reports an unreachable server when the count request fails', async () => {
    // Given the count request rejects
    rejectWith(new Error('network down'));

    // When the audio count is fetched
    const result = await fetchAudioCount(makeConnection());

    // Then the shared unreachable message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unreachable });
  });
});

describe('fetchItems', () => {
  it('returns parsed tracks from a successful response', async () => {
    // Given a successful items response
    respondWith(
      new Response(
        JSON.stringify({ Items: [{ Id: 'track-1', Name: 'Track One', RunTimeTicks: 10_000 }] }),
        { status: 200 },
      ),
    );

    // When a page of items is fetched
    const result = await fetchItems(makeConnection(), { offset: 0, limit: 50 });

    // Then the page contains the parsed track
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((track) => track.id)).toEqual(['track-1']);
  });

  it('sends the selected sort to Jellyfin', async () => {
    // Given Jellyfin returns a page of tracks
    respondWithCapturedUrl(
      new Response(JSON.stringify({ Items: [{ Id: 'track-1', Name: 'Track One' }] }), {
        status: 200,
      }),
    );

    // When a page is requested with latest-added sorting
    await fetchItems(makeConnection(), {
      offset: 0,
      limit: 50,
      sort: { sort: TrackSort.Date, direction: SortDirection.Descending },
    });

    // Then Jellyfin receives the matching server-side sort parameters
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('SortBy')).toBe('DateCreated');
    expect(query.get('SortOrder')).toBe('Descending');
  });

  it('sends the trimmed search query to Jellyfin', async () => {
    // Given Jellyfin returns a page of search results
    respondWithCapturedUrl(
      new Response(JSON.stringify({ Items: [] }), {
        status: 200,
      }),
    );

    // When a page is requested with a search query
    await fetchItems(makeConnection(), { offset: 0, limit: 50, query: '  night drive  ' });

    // Then Jellyfin receives the trimmed search term
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('SearchTerm')).toBe('night drive');
  });

  it('reports an invalid session for a failed items response', async () => {
    // Given the saved session is rejected
    respondWith(new Response('', { status: 401 }));

    // When a page of items is fetched
    const result = await fetchItems(makeConnection(), { offset: 0, limit: 50 });

    // Then the invalid-session message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidSession });
  });

  it('reports an unreachable server when the items request fails', async () => {
    // Given the items request rejects
    rejectWith(new Error('network down'));

    // When a page of items is fetched
    const result = await fetchItems(makeConnection(), { offset: 0, limit: 50 });

    // Then the shared unreachable message is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unreachable });
  });
});
