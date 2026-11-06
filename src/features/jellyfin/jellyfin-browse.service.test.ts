import { describe, expect, it } from 'bun:test';

import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { JellyfinConnection } from './jellyfin.types';
import {
  parseAlbumsResponse,
  parseArtistsResponse,
  parseArtistTracksResponse,
} from './jellyfin-browse.service';

function makeConnection(): JellyfinConnection {
  return {
    serverUrl: 'https://jf.example.com',
    userId: 'user-1',
    token: 'tok-1',
    deviceId: 'dev-1',
  };
}

describe('parseAlbumsResponse', () => {
  it('maps album items to album summaries', () => {
    // Given an album item with an artist, year and cover
    const payload = {
      Items: [
        {
          Id: 'album-1',
          Name: 'Blue',
          AlbumArtist: ' Joni Mitchell ',
          ProductionYear: 1971,
          ImageTags: { Primary: 'tag' },
        },
      ],
    };

    // When the response is parsed
    const result = parseAlbumsResponse(payload, makeConnection());

    // Then the album carries its name, artist, year and cover URL
    expect(result).toEqual({
      ok: true,
      value: [
        {
          id: 'album-1',
          name: 'Blue',
          artist: 'Joni Mitchell',
          year: 1971,
          artworkUrl:
            'https://jf.example.com/Items/album-1/Images/Primary?fillHeight=88&fillWidth=88&ApiKey=tok-1',
        },
      ],
    });
  });

  it('leaves out the optional fields the server does not send', () => {
    // Given an album item with only an id and a name
    const payload = { Items: [{ Id: 'album-2', Name: 'Untitled' }] };

    // When the response is parsed
    const result = parseAlbumsResponse(payload, makeConnection());

    // Then the album has no artist, year or cover
    expect(result).toEqual({ ok: true, value: [{ id: 'album-2', name: 'Untitled' }] });
  });

  it('skips items without an id or a name', () => {
    // Given one malformed item next to a valid one
    const payload = { Items: [{ Name: 'No id' }, { Id: 'album-3', Name: 'Kept' }] };

    // When the response is parsed
    const result = parseAlbumsResponse(payload, makeConnection());

    // Then only the valid album is returned
    expect(result).toEqual({ ok: true, value: [{ id: 'album-3', name: 'Kept' }] });
  });

  it('rejects a payload without an item list', () => {
    // Given a response that is not an item listing
    const payload = { Albums: [] };

    // When the response is parsed
    const result = parseAlbumsResponse(payload, makeConnection());

    // Then it reports an unexpected response
    expect(result).toEqual({ ok: false, error: RemoteSourceMessage.unexpectedResponse });
  });
});

describe('parseArtistsResponse', () => {
  it('maps artist items to artist summaries', () => {
    // Given one artist with a picture and one without
    const payload = {
      Items: [
        { Id: 'artist-1', Name: 'Nina Simone', ImageTags: { Primary: 'tag' } },
        { Id: 'artist-2', Name: 'Unknown' },
      ],
    };

    // When the response is parsed
    const result = parseArtistsResponse(payload, makeConnection());

    // Then each artist carries its name, and a picture URL only when it has one
    expect(result).toEqual({
      ok: true,
      value: [
        {
          id: 'artist-1',
          name: 'Nina Simone',
          artworkUrl:
            'https://jf.example.com/Items/artist-1/Images/Primary?fillHeight=88&fillWidth=88&ApiKey=tok-1',
        },
        { id: 'artist-2', name: 'Unknown' },
      ],
    });
  });
});

describe('parseArtistTracksResponse', () => {
  it('returns the tracks and each album they belong to once', () => {
    // Given two tracks from one album and a single from another
    const payload = {
      Items: [
        { Id: 'track-1', Name: 'Bend', AlbumId: 'album-1' },
        { Id: 'track-2', Name: 'Cornered', AlbumId: 'album-2' },
        { Id: 'track-3', Name: 'Thunderdays', AlbumId: 'album-1' },
      ],
    };

    // When the response is parsed
    const result = parseArtistTracksResponse(payload, makeConnection());

    // Then all tracks are kept and the albums are listed once, in first-seen order
    expect(result.ok && result.value.tracks.map((track) => track.title)).toEqual([
      'Bend',
      'Cornered',
      'Thunderdays',
    ]);
    expect(result.ok && result.value.albumIds).toEqual(['album-1', 'album-2']);
  });

  it('skips tracks that belong to no album when collecting albums', () => {
    // Given a loose track without an album
    const payload = { Items: [{ Id: 'track-1', Name: 'Loose' }] };

    // When the response is parsed
    const result = parseArtistTracksResponse(payload, makeConnection());

    // Then the track is kept but no album is listed
    expect(result.ok && result.value.tracks).toHaveLength(1);
    expect(result.ok && result.value.albumIds).toEqual([]);
  });
});
