import { afterEach, beforeEach, describe, expect, it } from 'bun:test';

import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';

let savedConnection: unknown = null;
const originalFetch = globalThis.fetch;
const secureCredentials = { ...(await import('@/lib/secure-credentials')) };

await mockModuleForFile('@/lib/secure-credentials', () => ({
  ...secureCredentials,
  loadConnection: async <C>(): Promise<C | null> => savedConnection as C | null,
}));

const { fetchAlbumsPage, fetchAlbumTracks, fetchArtistDetail, fetchArtistsPage } = await import(
  './browse.service'
);

const JELLYFIN_CONNECTION = {
  serverUrl: 'https://jf.example.com',
  userId: 'user-1',
  token: 'token-1',
  deviceId: 'device-1',
};
const SUBSONIC_CONNECTION = {
  serverUrl: 'https://sonic.example.com',
  username: 'ana',
  salt: 'abc',
  token: 'tok',
};

function respondWith(body: unknown, status = 200): () => URL {
  let requestedUrl = '';
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrl = input.toString();
      return new Response(JSON.stringify(body), { status });
    },
    { preconnect: originalFetch.preconnect },
  );
  return () => new URL(requestedUrl);
}

function subsonicBody(body: Record<string, unknown>): unknown {
  return { 'subsonic-response': { status: 'ok', ...body } };
}

beforeEach(() => {
  savedConnection = null;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('fetchAlbumsPage', () => {
  it('lists albums from Jellyfin when it is the source', async () => {
    // Given a stored Jellyfin connection with one album on the server
    savedConnection = JELLYFIN_CONNECTION;
    const requestedUrl = respondWith({ Items: [{ Id: 'album-1', Name: 'Blue' }] });

    // When a page of albums is fetched
    const albums = await fetchAlbumsPage('jellyfin', { offset: 0, limit: 50 });

    // Then the album comes from the Jellyfin server
    expect(requestedUrl().host).toBe('jf.example.com');
    expect(albums).toEqual([{ id: 'album-1', name: 'Blue' }]);
  });

  it('lists albums from Subsonic when it is the source', async () => {
    // Given a stored Subsonic connection with one album on the server
    savedConnection = SUBSONIC_CONNECTION;
    const requestedUrl = respondWith(
      subsonicBody({ searchResult3: { album: [{ id: 'al-1', name: 'Blue' }] } }),
    );

    // When a page of albums is fetched
    const albums = await fetchAlbumsPage('subsonic', { offset: 0, limit: 50 });

    // Then the album comes from the Subsonic server
    expect(requestedUrl().host).toBe('sonic.example.com');
    expect(albums).toEqual([{ id: 'al-1', name: 'Blue' }]);
  });

  it('rejects with the server error when the request fails', async () => {
    // Given a Jellyfin server that refuses the session
    savedConnection = JELLYFIN_CONNECTION;
    respondWith({}, 401);

    // When a page of albums is fetched
    const request = fetchAlbumsPage('jellyfin', { offset: 0, limit: 50 });

    // Then it rejects with the invalid session message
    await expect(request).rejects.toThrow(RemoteSourceMessage.invalidSession);
  });
});

describe('fetchArtistsPage', () => {
  it('lists artists from the source server', async () => {
    // Given a stored Jellyfin connection with one artist on the server
    savedConnection = JELLYFIN_CONNECTION;
    respondWith({ Items: [{ Id: 'artist-1', Name: 'Nina Simone' }] });

    // When a page of artists is fetched
    const artists = await fetchArtistsPage('jellyfin', { offset: 0, limit: 50 });

    // Then the artist is returned
    expect(artists).toEqual([{ id: 'artist-1', name: 'Nina Simone' }]);
  });
});

describe('fetchArtistDetail', () => {
  it('reads the artist from the source server', async () => {
    // Given a stored Jellyfin connection whose artist has one loose track
    savedConnection = JELLYFIN_CONNECTION;
    respondWith({ Items: [{ Id: 'track-1', Name: 'Bend' }] });

    // When the artist detail is fetched
    const detail = await fetchArtistDetail('jellyfin', 'artist-1');

    // Then the track is listed with no albums
    expect(detail.albums).toEqual([]);
    expect(detail.tracks.map((track) => track.title)).toEqual(['Bend']);
  });
});

describe('fetchAlbumTracks', () => {
  it('lists the tracks of an album from the source server', async () => {
    // Given a stored Jellyfin connection whose album has one track
    savedConnection = JELLYFIN_CONNECTION;
    respondWith({ Items: [{ Id: 'track-1', Name: 'Carey' }] });

    // When the album's tracks are fetched
    const tracks = await fetchAlbumTracks('jellyfin', 'album-1');

    // Then the track is returned
    expect(tracks.map((track) => track.title)).toEqual(['Carey']);
  });
});
