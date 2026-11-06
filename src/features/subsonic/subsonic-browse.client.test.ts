import { afterEach, describe, expect, it } from 'bun:test';

import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { SubsonicConnection } from './subsonic.types';
import {
  fetchAlbums,
  fetchAlbumTracks,
  fetchArtistDetail,
  fetchArtists,
} from './subsonic-browse.client';

const originalFetch = globalThis.fetch;
let requestedUrl = '';

function makeConnection(): SubsonicConnection {
  return { serverUrl: 'https://sonic.example.com', username: 'ana', salt: 'abc', token: 'tok' };
}

function respondWith(response: Response): void {
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrl = input.toString();
      return response;
    },
    { preconnect: originalFetch.preconnect },
  );
}

function okResponse(body: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ 'subsonic-response': { status: 'ok', ...body } }), {
    status: 200,
  });
}

/** Answers each request by endpoint and id, failing any request it does not expect. */
function respondByRequest(bodies: Readonly<Record<string, Record<string, unknown>>>): void {
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      const url = new URL(input.toString());
      const endpoint = url.pathname.split('/').pop() ?? '';
      const body = bodies[`${endpoint}:${url.searchParams.get('id')}`];
      return body === undefined ? new Response('', { status: 500 }) : okResponse(body);
    },
    { preconnect: originalFetch.preconnect },
  );
}

function requestedParams(): URLSearchParams {
  return new URL(requestedUrl).searchParams;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedUrl = '';
});

describe('fetchAlbums', () => {
  it('searches one page of albums only', async () => {
    // Given a server whose search returns one album
    respondWith(okResponse({ searchResult3: { album: [{ id: 'al-1', name: 'Blue' }] } }));

    // When the second page is fetched with a query
    const result = await fetchAlbums(makeConnection(), { offset: 50, limit: 50, query: ' blue ' });

    // Then it searches albums from that offset and skips songs and artists
    expect(requestedUrl.startsWith('https://sonic.example.com/rest/search3.view?')).toBe(true);
    expect(requestedParams().get('query')).toBe('blue');
    expect(requestedParams().get('albumCount')).toBe('50');
    expect(requestedParams().get('albumOffset')).toBe('50');
    expect(requestedParams().get('songCount')).toBe('0');
    expect(requestedParams().get('artistCount')).toBe('0');
    expect(result).toEqual({ ok: true, value: [{ id: 'al-1', name: 'Blue' }] });
  });

  it('reports an unreachable server when the request fails', async () => {
    // Given a server that cannot be reached
    globalThis.fetch = Object.assign(
      async () => {
        throw new Error('offline');
      },
      { preconnect: originalFetch.preconnect },
    );

    // When albums are fetched
    const result = await fetchAlbums(makeConnection(), { offset: 0, limit: 50 });

    // Then the failure says the server is unreachable
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unreachable });
  });
});

describe('fetchArtists', () => {
  it('searches one page of artists only', async () => {
    // Given a server whose search returns one artist
    respondWith(okResponse({ searchResult3: { artist: [{ id: 'ar-1', name: 'Nina' }] } }));

    // When the first page is fetched without a query
    const result = await fetchArtists(makeConnection(), { offset: 0, limit: 50 });

    // Then it searches artists with an empty query and skips songs and albums
    expect(requestedParams().get('query')).toBe('');
    expect(requestedParams().get('artistCount')).toBe('50');
    expect(requestedParams().get('artistOffset')).toBe('0');
    expect(requestedParams().get('albumCount')).toBe('0');
    expect(result).toEqual({ ok: true, value: [{ id: 'ar-1', name: 'Nina' }] });
  });
});

describe('fetchArtistDetail', () => {
  it('lists the artist albums and every song on them by title', async () => {
    // Given an artist with two albums of songs
    respondByRequest({
      'getArtist.view:ar-1': {
        artist: {
          id: 'ar-1',
          album: [
            { id: 'al-1', name: 'Blue' },
            { id: 'al-2', name: 'Court and Spark' },
          ],
        },
      },
      'getAlbum.view:al-1': { album: { id: 'al-1', song: [{ id: 's-1', title: 'River' }] } },
      'getAlbum.view:al-2': { album: { id: 'al-2', song: [{ id: 's-2', title: 'Help Me' }] } },
    });

    // When the artist detail is fetched
    const result = await fetchArtistDetail(makeConnection(), 'ar-1');

    // Then the albums keep their order and the songs from all albums are sorted by title
    expect(result.ok && result.value.albums.map((album) => album.name)).toEqual([
      'Blue',
      'Court and Spark',
    ]);
    expect(result.ok && result.value.tracks.map((track) => track.title)).toEqual([
      'Help Me',
      'River',
    ]);
  });

  it('reports the failure when an album cannot be read', async () => {
    // Given an artist whose only album fails to load
    respondByRequest({
      'getArtist.view:ar-1': { artist: { id: 'ar-1', album: [{ id: 'al-1', name: 'Blue' }] } },
    });

    // When the artist detail is fetched
    const result = await fetchArtistDetail(makeConnection(), 'ar-1');

    // Then the failure is reported
    expect(result.ok).toBe(false);
  });
});

describe('fetchAlbumTracks', () => {
  it('reads the songs from the album endpoint', async () => {
    // Given a server that describes the album
    respondWith(okResponse({ album: { id: 'al-1', song: [{ id: 's-1', title: 'Carey' }] } }));

    // When the album's tracks are fetched
    const result = await fetchAlbumTracks(makeConnection(), 'al-1');

    // Then it asks getAlbum for that id and returns the songs
    expect(requestedUrl.startsWith('https://sonic.example.com/rest/getAlbum.view?')).toBe(true);
    expect(requestedParams().get('id')).toBe('al-1');
    expect(result.ok && result.value.map((track) => track.title)).toEqual(['Carey']);
  });
});
