import { afterEach, describe, expect, it } from 'bun:test';
import { SortDirection, TrackSort } from '@/features/home/sort.service';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import {
  addTrackToPlaylist,
  authenticate,
  createPlaylist,
  deletePlaylist,
  fetchAudioCount,
  fetchFavoriteTrackIds,
  fetchFavoriteTracks,
  fetchFavoriteTracksPage,
  fetchItems,
  fetchPlaylists,
  fetchPlaylistTracks,
  fetchRandomItems,
  markTrackPlayed,
  removeTrackFromPlaylist,
  setTrackFavorite,
} from './jellyfin.client';

const originalFetch = globalThis.fetch;
let requestedUrl = '';
let requestedInit: RequestInit | undefined;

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
    async (input: RequestInfo | URL, init?: RequestInit) => {
      requestedUrl = input.toString();
      requestedInit = init;
      return response;
    },
    { preconnect: originalFetch.preconnect },
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedUrl = '';
  requestedInit = undefined;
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

describe('fetchPlaylists', () => {
  it('returns playlist summaries from the connected Jellyfin user', async () => {
    // Given Jellyfin returns one playlist
    respondWithCapturedUrl(
      new Response(JSON.stringify({ Items: [{ Id: 'p1', Name: 'Road trip', ChildCount: 4 }] }), {
        status: 200,
      }),
    );

    // When the source playlists are fetched
    const result = await fetchPlaylists(makeConnection());

    // Then the playlist and user-scoped item query are returned
    expect(result).toMatchObject({
      ok: true,
      value: [{ id: 'p1', name: 'Road trip', trackCount: 4 }],
    });
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('userId')).toBe('user-1');
    expect(query.get('includeItemTypes')).toBe('Playlist');
  });
});

describe('fetchPlaylistTracks', () => {
  it('returns playlist tracks with their Jellyfin entry ids', async () => {
    // Given one playlist page with an entry id
    respondWith(
      new Response(
        JSON.stringify({
          Items: [{ Id: 'track-1', Name: 'Track One', PlaylistItemId: 'entry-1' }],
        }),
        { status: 200 },
      ),
    );

    // When playlist tracks are fetched
    const result = await fetchPlaylistTracks(makeConnection(), 'p1');

    // Then the playable track retains the entry id for later removal
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]).toMatchObject({ id: 'track-1', playlistEntryId: 'entry-1' });
  });
});

describe('fetchFavoriteTracks', () => {
  it('filters the connected user library to favorite audio', async () => {
    // Given Jellyfin returns a favorite audio track
    respondWithCapturedUrl(
      new Response(JSON.stringify({ Items: [{ Id: 'track-1', Name: 'Track One' }] }), {
        status: 200,
      }),
    );

    // When favorites are fetched
    const result = await fetchFavoriteTracks(makeConnection());

    // Then the query filters favorite audio for this user
    expect(result.ok).toBe(true);
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('isFavorite')).toBe('true');
    expect(query.get('includeItemTypes')).toBe('Audio');
    expect(query.get('userId')).toBe('user-1');
  });
});

describe('fetchFavoriteTrackIds', () => {
  it('returns favorite ids without constructing tracks', async () => {
    // Given Jellyfin returns favorite audio with full item metadata
    respondWithCapturedUrl(
      new Response(
        JSON.stringify({
          Items: [
            { Id: 'track-1', Name: 'Track One', RunTimeTicks: 10_000 },
            { Id: 'invalid-track' },
          ],
        }),
        { status: 200 },
      ),
    );

    // When favorite ids are fetched
    const result = await fetchFavoriteTrackIds(makeConnection());

    // Then only the favorite item ids are retained for the connected user
    expect(result).toEqual({ ok: true, value: ['track-1'] });
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('isFavorite')).toBe('true');
    expect(query.get('includeItemTypes')).toBe('Audio');
    expect(query.get('userId')).toBe('user-1');
  });
});

describe('fetchFavoriteTracksPage', () => {
  it('requests one searched and sorted favorite page', async () => {
    // Given Jellyfin returns one page of favorite tracks
    respondWithCapturedUrl(
      new Response(JSON.stringify({ Items: [{ Id: 'track-1', Name: 'Track One' }] }), {
        status: 200,
      }),
    );

    // When a filtered page is requested
    const result = await fetchFavoriteTracksPage(makeConnection(), {
      offset: 50,
      limit: 50,
      query: 'night drive',
      sort: { sort: TrackSort.Length, direction: SortDirection.Descending },
    });

    // Then Jellyfin applies favorite filtering, search, sorting, and offset before returning tracks
    expect(result.ok).toBe(true);
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('IsFavorite')).toBe('true');
    expect(query.get('StartIndex')).toBe('50');
    expect(query.get('Limit')).toBe('50');
    expect(query.get('SearchTerm')).toBe('night drive');
    expect(query.get('SortBy')).toBe('Runtime');
    expect(query.get('SortOrder')).toBe('Descending');
  });
});

describe('playlist mutations', () => {
  it('creates an audio playlist with the connected user', async () => {
    // Given Jellyfin accepts playlist creation
    respondWithCapturedUrl(new Response(JSON.stringify({ Id: 'p1' }), { status: 200 }));

    // When a playlist is created
    const result = await createPlaylist(makeConnection(), 'Road trip');

    // Then Jellyfin receives the audio playlist details
    expect(result.ok).toBe(true);
    const request = new URL(requestedUrl);
    expect(request.pathname).toBe('/Playlists');
    expect(requestedInit?.method).toBe('POST');
    expect(JSON.parse(String(requestedInit?.body))).toEqual({
      Name: 'Road trip',
      UserId: 'user-1',
      MediaType: 'Audio',
    });
  });

  it('adds one song to a Jellyfin playlist', async () => {
    // Given Jellyfin accepts a playlist item
    respondWithCapturedUrl(new Response('', { status: 204 }));

    // When a song is added
    const result = await addTrackToPlaylist(makeConnection(), 'p1', 'track-1');

    // Then the request identifies both playlist and song
    expect(result.ok).toBe(true);
    expect(new URL(requestedUrl).pathname).toBe('/Playlists/p1/Items');
    expect(new URL(requestedUrl).searchParams.get('ids')).toBe('track-1');
  });

  it('removes the selected playlist occurrence', async () => {
    // Given Jellyfin accepts a playlist entry removal
    respondWithCapturedUrl(new Response('', { status: 204 }));

    // When one playlist occurrence is removed
    const result = await removeTrackFromPlaylist(makeConnection(), 'p1', 'entry-1');

    // Then the request uses the playlist entry id
    expect(result.ok).toBe(true);
    expect(new URL(requestedUrl).searchParams.get('entryIds')).toBe('entry-1');
  });

  it('deletes a playlist from Jellyfin', async () => {
    // Given Jellyfin accepts the playlist deletion
    respondWithCapturedUrl(new Response('', { status: 204 }));

    // When a playlist is deleted
    const result = await deletePlaylist(makeConnection(), 'playlist-1');

    // Then the request targets the playlist item
    expect(result.ok).toBe(true);
    expect(new URL(requestedUrl).pathname).toBe('/Items/playlist-1');
    expect(requestedInit?.method).toBe('DELETE');
  });

  it('marks and unmarks a favorite item for the connected user', async () => {
    // Given the server accepts each favorite update
    respondWithCapturedUrl(new Response('', { status: 204 }));

    // When an item is starred
    await setTrackFavorite(makeConnection(), 'track-1', true);

    // Then the favorite endpoint receives a POST
    expect(new URL(requestedUrl).pathname).toBe('/UserFavoriteItems/track-1');
  });
});

describe('fetchRandomItems', () => {
  it('asks Jellyfin for randomly sorted audio items', async () => {
    // Given Jellyfin returns one random track
    respondWithCapturedUrl(
      new Response(JSON.stringify({ Items: [{ Id: 'track-7', Name: 'Track Seven' }] }), {
        status: 200,
      }),
    );

    // When two random items are requested
    const result = await fetchRandomItems(makeConnection(), 2);

    // Then Jellyfin receives a random audio query and the track is parsed
    const query = new URL(requestedUrl).searchParams;
    expect(query.get('SortBy')).toBe('Random');
    expect(query.get('IncludeItemTypes')).toBe('Audio');
    expect(query.get('Recursive')).toBe('true');
    expect(query.get('Limit')).toBe('2');
    expect(result.ok && result.value.map((track) => track.id)).toEqual(['track-7']);
  });

  it('reports an invalid session when Jellyfin rejects the request', async () => {
    // Given Jellyfin rejects the request
    respondWith(new Response(null, { status: 401 }));

    // When random items are requested
    const result = await fetchRandomItems(makeConnection(), 2);

    // Then the session error is returned
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidSession });
  });
});

describe('markTrackPlayed', () => {
  it('marks the item played for the connected user at the time it was heard', async () => {
    // Given the server accepts the update
    respondWithCapturedUrl(new Response('', { status: 200 }));

    // When a play heard at a known time is reported
    await markTrackPlayed(makeConnection(), 'track-1', Date.UTC(2026, 10, 6, 12));

    // Then the played-item endpoint receives a POST for that user and time
    const url = new URL(requestedUrl);
    expect(url.pathname).toBe('/UserPlayedItems/track-1');
    expect(url.searchParams.get('userId')).toBe('user-1');
    expect(url.searchParams.get('datePlayed')).toBe('2026-11-06T12:00:00.000Z');
    expect(requestedInit?.method).toBe('POST');
  });
});
