import { describe, expect, it } from 'bun:test';

import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { SubsonicConnection } from './subsonic.types';
import {
  parseAlbumResponse,
  parseArtistResponse,
  parseSearchAlbumsResponse,
  parseSearchArtistsResponse,
} from './subsonic-browse.service';

function makeConnection(): SubsonicConnection {
  return { serverUrl: 'https://sonic.example.com', username: 'ana', salt: 'abc', token: 'tok' };
}

function wrap(body: Record<string, unknown>): unknown {
  return { 'subsonic-response': { status: 'ok', ...body } };
}

describe('parseSearchAlbumsResponse', () => {
  it('maps search albums to album summaries', () => {
    // Given a search result with one album that has an artist, year and cover
    const payload = wrap({
      searchResult3: {
        album: [{ id: 'al-1', name: 'Blue', artist: 'Joni Mitchell', year: 1971, coverArt: 'c1' }],
      },
    });

    // When the response is parsed
    const result = parseSearchAlbumsResponse(payload, makeConnection());

    // Then the album keeps its fields and points its cover at getCoverArt
    expect(result.ok).toBe(true);
    const album = result.ok ? result.value[0] : undefined;
    expect(album).toMatchObject({ id: 'al-1', name: 'Blue', artist: 'Joni Mitchell', year: 1971 });
    expect(album?.artworkUrl).toContain('https://sonic.example.com/rest/getCoverArt.view?id=c1');
  });

  it('returns no albums when the search result has none', () => {
    // Given a search result without an album list
    const payload = wrap({ searchResult3: {} });

    // When the response is parsed
    const result = parseSearchAlbumsResponse(payload, makeConnection());

    // Then the list is empty
    expect(result).toEqual({ ok: true, value: [] });
  });

  it('rejects a payload that is not a Subsonic response', () => {
    // Given an unrelated payload
    const payload = { albums: [] };

    // When the response is parsed
    const result = parseSearchAlbumsResponse(payload, makeConnection());

    // Then it reports an unexpected response
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unexpectedResponse });
  });
});

describe('parseSearchArtistsResponse', () => {
  it('maps search artists and skips entries without a name', () => {
    // Given a search result with one valid and one nameless artist
    const payload = wrap({
      searchResult3: { artist: [{ id: 'ar-1', name: 'Nina Simone' }, { id: 'ar-2' }] },
    });

    // When the response is parsed
    const result = parseSearchArtistsResponse(payload, makeConnection());

    // Then only the named artist is returned
    expect(result).toEqual({ ok: true, value: [{ id: 'ar-1', name: 'Nina Simone' }] });
  });
});

describe('parseArtistResponse', () => {
  it('returns the albums of the artist', () => {
    // Given an artist response listing a single album as an object
    const payload = wrap({
      artist: { id: 'ar-1', name: 'Nina Simone', album: { id: 'al-9', name: 'Pastel Blues' } },
    });

    // When the response is parsed
    const result = parseArtistResponse(payload, makeConnection());

    // Then that album is returned
    expect(result).toEqual({ ok: true, value: [{ id: 'al-9', name: 'Pastel Blues' }] });
  });

  it('rejects a response without an artist', () => {
    // Given an ok response missing the artist
    const payload = wrap({});

    // When the response is parsed
    const result = parseArtistResponse(payload, makeConnection());

    // Then it reports an unexpected response
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unexpectedResponse });
  });
});

describe('parseAlbumResponse', () => {
  it('returns the songs of the album as tracks', () => {
    // Given an album response with two songs
    const payload = wrap({
      album: {
        id: 'al-1',
        song: [
          { id: 's-1', title: 'All I Want' },
          { id: 's-2', title: 'My Old Man' },
        ],
      },
    });

    // When the response is parsed
    const result = parseAlbumResponse(payload, makeConnection());

    // Then the songs come back in album order
    expect(result.ok && result.value.map((track) => track.title)).toEqual([
      'All I Want',
      'My Old Man',
    ]);
  });

  it('rejects a response without an album', () => {
    // Given an ok response missing the album
    const payload = wrap({});

    // When the response is parsed
    const result = parseAlbumResponse(payload, makeConnection());

    // Then it reports an unexpected response
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unexpectedResponse });
  });
});
