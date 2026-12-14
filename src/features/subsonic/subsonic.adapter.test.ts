import { afterEach, describe, expect, it } from 'bun:test';

import { respondInOrder, restoreFetch } from '@/shared/remote-source/fetch.test-support';
import type { RemoteCredentials } from '@/shared/remote-source/remote-source.contract';

import { subsonicAdapter } from './subsonic.adapter';

const CREDENTIALS: RemoteCredentials = {
  serverUrl: 'https://sonic.example.com/',
  username: 'ana',
  password: 'secret',
};

function makeCountResponse(count: number): Response {
  return new Response(JSON.stringify({ 'subsonic-response': { scanStatus: { count } } }), {
    status: 200,
  });
}

afterEach(restoreFetch);

describe('subsonicAdapter.connect', () => {
  it('returns a stored connection after ping and count succeed', async () => {
    // Given Subsonic accepts the credentials and returns a scan count
    respondInOrder([
      new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }), { status: 200 }),
      makeCountResponse(42),
    ]);

    // When the adapter connects
    const result = await subsonicAdapter.connect(CREDENTIALS);

    // Then the connection and count are returned
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.trackCount).toBe(42);
    expect(result.connection.serverUrl).toBe('https://sonic.example.com');
  });

  it('returns the ping error when the server rejects login', async () => {
    // Given Subsonic rejects the login request
    respondInOrder([new Response('', { status: 401 })]);

    // When the adapter connects
    const result = await subsonicAdapter.connect(CREDENTIALS);

    // Then the login error is returned without requesting the count
    expect(result).toEqual({
      ok: false,
      error: 'Login failed. Check the server URL and your credentials.',
    });
  });
});

describe('subsonicAdapter.connect with an invalid address', () => {
  it('returns the validation reason without contacting the server', async () => {
    // Given a server address with embedded credentials
    const credentials = { ...CREDENTIALS, serverUrl: 'https://ana:secret@host.example.com' };

    // When the adapter connects
    const result = await subsonicAdapter.connect(credentials);

    // Then the address is rejected before any request is made
    expect(result).toEqual({
      ok: false,
      error:
        'Remove the username and password from the address and enter them in the login fields instead.',
    });
  });
});

describe('subsonicAdapter.reconnect', () => {
  it('returns the refreshed count when the saved session is valid', async () => {
    // Given a saved connection whose session still works
    respondInOrder([makeCountResponse(7)]);

    // When the adapter reconnects
    const result = await subsonicAdapter.reconnect({
      serverUrl: 'https://sonic.example.com',
      username: 'ana',
      salt: 'salt-1',
      token: 'token-1',
    });

    // Then the refreshed count is returned
    expect(result).toEqual({ ok: true, trackCount: 7 });
  });

  it('reports failure when the saved session is rejected', async () => {
    // Given a saved connection whose session is invalid
    respondInOrder([new Response('', { status: 401 })]);

    // When the adapter reconnects
    const result = await subsonicAdapter.reconnect({
      serverUrl: 'https://sonic.example.com',
      username: 'ana',
      salt: 'salt-1',
      token: 'token-1',
    });

    // Then reconnect reports failure
    expect(result).toEqual({ ok: false });
  });
});

describe('subsonicAdapter.fetchTracks', () => {
  it('returns tracks from a successful page response', async () => {
    // Given a page response containing one song
    respondInOrder([
      new Response(
        JSON.stringify({
          'subsonic-response': {
            searchResult3: { song: [{ id: 'song-1', title: 'Song One', duration: 120 }] },
          },
        }),
        { status: 200 },
      ),
    ]);

    // When the adapter fetches a page
    const tracks = await subsonicAdapter.fetchTracks(
      {
        serverUrl: 'https://sonic.example.com',
        username: 'ana',
        salt: 'salt-1',
        token: 'token-1',
      },
      { offset: 0, limit: 50 },
    );

    // Then the parsed song is returned
    expect(tracks.map((track) => track.id)).toEqual(['song-1']);
  });

  it('throws when the page request fails', async () => {
    // Given the page request returns a failed status
    respondInOrder([new Response('', { status: 401 })]);

    // When the adapter fetches a page
    const fetchTracks = subsonicAdapter.fetchTracks(
      {
        serverUrl: 'https://sonic.example.com',
        username: 'ana',
        salt: 'salt-1',
        token: 'token-1',
      },
      { offset: 0, limit: 50 },
    );

    // Then the page error is raised for the hook boundary
    await expect(fetchTracks).rejects.toThrow('The saved session is no longer valid.');
  });
});
