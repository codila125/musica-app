import { afterEach, describe, expect, it } from 'bun:test';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import {
  capturedRequest,
  rejectWith,
  respondWith,
  respondWithCapturedUrl,
  restoreFetch,
} from '@/shared/remote-source/fetch.test-support';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import {
  addTrackToPlaylist,
  createAuth,
  createPlaylist,
  deletePlaylist,
  fetchFavoriteTrackIds,
  fetchFavoriteTracks,
  fetchPlaylists,
  fetchPlaylistTracks,
  fetchRandomSongs,
  fetchScanCount,
  fetchSongs,
  ping,
  removeTrackFromPlaylist,
  scrobbleTrack,
  setTrackFavorite,
} from './subsonic.client';

function makeConnection(): SubsonicConnection {
  return {
    serverUrl: 'https://sonic.example.com',
    username: 'ana',
    salt: 'salt-1',
    token: 'token-1',
  };
}

afterEach(restoreFetch);

describe('createAuth', () => {
  it('creates a salt and token through the crypto boundary', async () => {
    // Given the test crypto boundary returns deterministic bytes

    // When credentials are prepared
    const auth = await createAuth('secret');

    // Then the generated salt and token are returned
    expect(auth).toEqual({ salt: '0000000000000000', token: '00000000000000000000000000000000' });
  });
});

describe('a refused request', () => {
  it('fails instead of looking like an empty library', async () => {
    // Given a server that refuses the login, which Subsonic reports with HTTP 200
    respondWith(
      new Response(
        JSON.stringify({
          'subsonic-response': {
            status: 'failed',
            error: { code: 40, message: 'Wrong username or password' },
          },
        }),
        { status: 200 },
      ),
    );

    // When random songs are asked for
    const result = await fetchRandomSongs(makeConnection(), 50);

    // Then the listener can be told why there are none
    expect(result).toEqual({ ok: false, error: 'Wrong username or password' });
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
    const query = new URL(capturedRequest.url).searchParams;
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

describe('fetchPlaylists', () => {
  it('returns playlists from the connected Subsonic account', async () => {
    // Given Subsonic returns a playlist summary
    respondWithCapturedUrl(
      new Response(
        JSON.stringify({
          'subsonic-response': {
            status: 'ok',
            playlists: { playlist: [{ id: 'p1', name: 'Road trip', songCount: 4 }] },
          },
        }),
        { status: 200 },
      ),
    );

    // When the source playlists are fetched
    const result = await fetchPlaylists(makeConnection());

    // Then the playlist summary and authenticated endpoint are returned
    expect(result).toMatchObject({
      ok: true,
      value: [{ id: 'p1', name: 'Road trip', trackCount: 4 }],
    });
    expect(new URL(capturedRequest.url).pathname).toContain('/rest/getPlaylists.view');
  });
});

describe('fetchPlaylistTracks', () => {
  it('returns playable songs in their Subsonic playlist order', async () => {
    // Given Subsonic returns one playlist entry
    respondWithCapturedUrl(
      new Response(
        JSON.stringify({
          'subsonic-response': {
            status: 'ok',
            playlist: { entry: [{ id: 'song-1', title: 'Song One', duration: 90 }] },
          },
        }),
        { status: 200 },
      ),
    );

    // When the playlist tracks are fetched
    const result = await fetchPlaylistTracks(makeConnection(), 'p1');

    // Then the song carries its server list position
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]).toMatchObject({ id: 'song-1', playlistEntryId: '0' });
    expect(new URL(capturedRequest.url).searchParams.get('id')).toBe('p1');
  });
});

describe('fetchFavoriteTracks', () => {
  it('returns starred songs from Subsonic', async () => {
    // Given Subsonic returns one starred song
    respondWithCapturedUrl(
      new Response(
        JSON.stringify({
          'subsonic-response': {
            status: 'ok',
            starred2: { song: [{ id: 'song-1', title: 'Song One', duration: 90 }] },
          },
        }),
        { status: 200 },
      ),
    );

    // When favorites are fetched
    const result = await fetchFavoriteTracks(makeConnection());

    // Then the starred track is returned
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((track) => track.id)).toEqual(['song-1']);
  });
});

describe('fetchFavoriteTrackIds', () => {
  it('returns starred song ids without constructing tracks', async () => {
    // Given Subsonic returns starred songs with full song metadata
    respondWith(
      new Response(
        JSON.stringify({
          'subsonic-response': {
            status: 'ok',
            starred2: {
              song: [{ id: 'song-1', title: 'Song One', duration: 65 }, { id: 'invalid-song' }],
            },
          },
        }),
        { status: 200 },
      ),
    );

    // When favorite ids are fetched
    const result = await fetchFavoriteTrackIds(makeConnection());

    // Then only the starred song ids are retained
    expect(result).toEqual({ ok: true, value: ['song-1'] });
  });
});

describe('playlist mutations', () => {
  it('creates a named playlist', async () => {
    // Given Subsonic accepts playlist creation
    respondWithCapturedUrl(
      new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }), { status: 200 }),
    );

    // When a playlist is created
    const result = await createPlaylist(makeConnection(), 'Road trip');

    // Then its name is encoded in the create request
    expect(result.ok).toBe(true);
    expect(new URL(capturedRequest.url).pathname).toContain('/rest/createPlaylist.view');
    expect(new URL(capturedRequest.url).searchParams.get('name')).toBe('Road trip');
  });

  it('adds and removes songs by server playlist position', async () => {
    // Given Subsonic accepts playlist updates
    respondWithCapturedUrl(
      new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }), { status: 200 }),
    );

    // When a song is added
    await addTrackToPlaylist(makeConnection(), 'p1', 'song-1');

    // Then the request uses the Subsonic add-song field
    expect(new URL(capturedRequest.url).searchParams.get('songIdToAdd')).toBe('song-1');
    await removeTrackFromPlaylist(makeConnection(), 'p1', '2');

    // And removal addresses the occurrence position
    expect(new URL(capturedRequest.url).searchParams.get('songIndexToRemove')).toBe('2');
  });

  it('deletes a playlist from Subsonic', async () => {
    // Given Subsonic accepts the playlist deletion
    respondWithCapturedUrl(
      new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }), { status: 200 }),
    );

    // When a playlist is deleted
    const result = await deletePlaylist(makeConnection(), 'playlist-2');

    // Then the deletePlaylist request identifies the selected playlist
    expect(result.ok).toBe(true);
    expect(new URL(capturedRequest.url).pathname).toContain('/rest/deletePlaylist.view');
    expect(new URL(capturedRequest.url).searchParams.get('id')).toBe('playlist-2');
  });

  it('stars and unstars a song on the connected server', async () => {
    // Given Subsonic accepts favorite updates
    respondWithCapturedUrl(
      new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }), { status: 200 }),
    );

    // When a song is starred
    await setTrackFavorite(makeConnection(), 'song-1', true);

    // Then the star endpoint is called with the song id
    expect(new URL(capturedRequest.url).pathname).toContain('/rest/star.view');
    expect(new URL(capturedRequest.url).searchParams.get('id')).toBe('song-1');
  });
});

describe('collection cancellation', () => {
  it('forwards cancellation to a playlist request', async () => {
    // Given a collection request with a cancellation signal
    const controller = new AbortController();
    respondWithCapturedUrl(
      new Response(
        JSON.stringify({ 'subsonic-response': { status: 'ok', playlist: { entry: [] } } }),
      ),
    );

    // When the playlist is fetched
    await fetchPlaylistTracks(makeConnection(), 'playlist', controller.signal);
    controller.abort();

    // Then the native request carries the signal
    expect(capturedRequest.init?.signal?.aborted).toBe(true);
  });
});

describe('fetchRandomSongs', () => {
  it('asks Subsonic for the requested number of random songs', async () => {
    // Given Subsonic returns one random song
    respondWithCapturedUrl(
      new Response(
        JSON.stringify({
          'subsonic-response': { randomSongs: { song: [{ id: 'song-7', title: 'Seven' }] } },
        }),
        { status: 200 },
      ),
    );

    // When two random songs are requested
    const result = await fetchRandomSongs(makeConnection(), 2);

    // Then getRandomSongs receives the size and the song is parsed
    expect(new URL(capturedRequest.url).pathname).toBe('/rest/getRandomSongs.view');
    expect(new URL(capturedRequest.url).searchParams.get('size')).toBe('2');
    expect(result.ok && result.value.map((track) => track.id)).toEqual(['song-7']);
  });
});

describe('scrobbleTrack', () => {
  it('submits the song as played at the time it was heard', async () => {
    // Given Subsonic accepts the scrobble
    respondWithCapturedUrl(
      new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }), { status: 200 }),
    );

    // When a play heard at a known time is reported
    const result = await scrobbleTrack(makeConnection(), 'song-1', 1_700_000_000_000);

    // Then scrobble receives a submission for that song and time
    const url = new URL(capturedRequest.url);
    expect(result.ok).toBe(true);
    expect(url.pathname).toBe('/rest/scrobble.view');
    expect(url.searchParams.get('id')).toBe('song-1');
    expect(url.searchParams.get('time')).toBe('1700000000000');
    expect(url.searchParams.get('submission')).toBe('true');
  });
});
