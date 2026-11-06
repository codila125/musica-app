import { afterEach, describe, expect, it } from 'bun:test';

import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { JellyfinConnection } from './jellyfin.types';
import {
  fetchAlbums,
  fetchAlbumTracks,
  fetchArtistDetail,
  fetchArtists,
} from './jellyfin-browse.client';

const originalFetch = globalThis.fetch;
let requestedUrl = '';
let requestedUrls: string[] = [];

function makeConnection(): JellyfinConnection {
  return {
    serverUrl: 'https://jf.example.com',
    userId: 'user-1',
    token: 'token-1',
    deviceId: 'device-1',
  };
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

function itemsResponse(items: readonly Record<string, unknown>[]): Response {
  return new Response(JSON.stringify({ Items: items }), { status: 200 });
}

function requestedParams(): URLSearchParams {
  return new URL(requestedUrl).searchParams;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedUrl = '';
  requestedUrls = [];
});

function respondInOrder(responses: readonly Response[]): void {
  let index = 0;
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrls.push(input.toString());
      const response = responses[index];
      index += 1;
      if (response === undefined) throw new Error('Unexpected request');
      return response;
    },
    { preconnect: originalFetch.preconnect },
  );
}

function paramsOf(url: string | undefined): URLSearchParams {
  return new URL(url ?? '').searchParams;
}

describe('fetchAlbums', () => {
  it('requests one page of albums sorted by name', async () => {
    // Given a server that lists one album
    respondWith(itemsResponse([{ Id: 'album-1', Name: 'Blue' }]));

    // When the second page is fetched
    const result = await fetchAlbums(makeConnection(), { offset: 50, limit: 50 });

    // Then it asks for music albums from that offset and returns them
    expect(requestedUrl.startsWith('https://jf.example.com/Items?')).toBe(true);
    expect(requestedParams().get('IncludeItemTypes')).toBe('MusicAlbum');
    expect(requestedParams().get('SortBy')).toBe('SortName');
    expect(requestedParams().get('StartIndex')).toBe('50');
    expect(requestedParams().get('Limit')).toBe('50');
    expect(result).toEqual({ ok: true, value: [{ id: 'album-1', name: 'Blue' }] });
  });

  it('passes the search text to the server', async () => {
    // Given a server that lists albums
    respondWith(itemsResponse([]));

    // When albums are fetched with a search query
    await fetchAlbums(makeConnection(), { offset: 0, limit: 50, query: ' blue ' });

    // Then the trimmed query is sent as the search term
    expect(requestedParams().get('SearchTerm')).toBe('blue');
  });

  it('reports an expired session when the server refuses the request', async () => {
    // Given a server that rejects the token
    respondWith(new Response('', { status: 401 }));

    // When albums are fetched
    const result = await fetchAlbums(makeConnection(), { offset: 0, limit: 50 });

    // Then the failure says the session is invalid
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidSession });
  });
});

describe('fetchArtists', () => {
  it('requests one page of album artists sorted by name', async () => {
    // Given a server that lists one artist
    respondWith(itemsResponse([{ Id: 'artist-1', Name: 'Nina Simone' }]));

    // When the first page is fetched
    const result = await fetchArtists(makeConnection(), { offset: 0, limit: 50 });

    // Then it asks the album artist listing and returns the artist
    expect(requestedUrl.startsWith('https://jf.example.com/Artists/AlbumArtists?')).toBe(true);
    expect(requestedParams().get('SortBy')).toBe('SortName');
    expect(requestedParams().get('StartIndex')).toBe('0');
    expect(result).toEqual({ ok: true, value: [{ id: 'artist-1', name: 'Nina Simone' }] });
  });
});

describe('fetchArtistDetail', () => {
  it('lists the artist tracks and the albums they come from', async () => {
    // Given an artist whose tracks belong to an album with no album artist tag
    respondInOrder([
      itemsResponse([{ Id: 'track-1', Name: 'Bend', AlbumId: 'album-1' }]),
      itemsResponse([{ Id: 'album-1', Name: "You Can't Stop Da Funk" }]),
    ]);

    // When the artist detail is fetched
    const result = await fetchArtistDetail(makeConnection(), 'artist-1');

    // Then tracks are matched by artist and albums are looked up by the tracks' album ids
    expect(paramsOf(requestedUrls[0]).get('ArtistIds')).toBe('artist-1');
    expect(paramsOf(requestedUrls[0]).get('IncludeItemTypes')).toBe('Audio');
    expect(paramsOf(requestedUrls[0]).get('SortBy')).toBe('SortName');
    expect(paramsOf(requestedUrls[1]).get('Ids')).toBe('album-1');
    expect(paramsOf(requestedUrls[1]).get('SortBy')).toBe('ProductionYear,SortName');
    expect(result.ok && result.value.albums).toEqual([
      { id: 'album-1', name: "You Can't Stop Da Funk" },
    ]);
    expect(result.ok && result.value.tracks.map((track) => track.title)).toEqual(['Bend']);
  });

  it('skips the album lookup when the artist has no tracks', async () => {
    // Given an artist with no tracks
    respondInOrder([itemsResponse([])]);

    // When the artist detail is fetched
    const result = await fetchArtistDetail(makeConnection(), 'artist-1');

    // Then only one request is made and the detail is empty
    expect(requestedUrls).toHaveLength(1);
    expect(result).toEqual({ ok: true, value: { albums: [], tracks: [] } });
  });

  it('reports the failure when the album lookup fails', async () => {
    // Given the album lookup is refused after the tracks load
    respondInOrder([
      itemsResponse([{ Id: 'track-1', Name: 'Bend', AlbumId: 'album-1' }]),
      new Response('', { status: 401 }),
    ]);

    // When the artist detail is fetched
    const result = await fetchArtistDetail(makeConnection(), 'artist-1');

    // Then the failure is reported
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.invalidSession });
  });
});

describe('fetchAlbumTracks', () => {
  it('requests the tracks of one album in disc and track order', async () => {
    // Given a server that lists the album's tracks
    respondWith(itemsResponse([{ Id: 'track-1', Name: 'Carey' }]));

    // When the album's tracks are fetched
    const result = await fetchAlbumTracks(makeConnection(), 'album-1');

    // Then it lists audio under that album by disc, then track number
    expect(requestedParams().get('ParentId')).toBe('album-1');
    expect(requestedParams().get('IncludeItemTypes')).toBe('Audio');
    expect(requestedParams().get('SortBy')).toBe('ParentIndexNumber,IndexNumber,SortName');
    expect(result.ok && result.value.map((track) => track.title)).toEqual(['Carey']);
  });
});
