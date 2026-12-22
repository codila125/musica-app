import { describe, expect, it } from 'bun:test';

import {
  buildAuthParams,
  parsePingResponse,
  parsePlaylistResponse,
  parsePlaylistsResponse,
  parseRandomSongsResponse,
  parseScanCount,
  parseSongsResponse,
  parseStarredTracksResponse,
} from './subsonic.service';
import type { SubsonicConnection } from './subsonic.types';

function makeConnection(overrides: Partial<SubsonicConnection> = {}): SubsonicConnection {
  return {
    serverUrl: 'https://sonic.example.com',
    username: 'ana',
    salt: 'abc',
    token: 'tok',
    ...overrides,
  };
}

describe('buildAuthParams', () => {
  it('includes the user, token, salt, client and json format', () => {
    // Given a username, token and salt
    const params = buildAuthParams({ username: 'alice', token: 'deadbeef', salt: 'abc' });

    // When inspected
    // Then it carries the Subsonic auth query fields
    expect(params).toContain('u=alice');
    expect(params).toContain('t=deadbeef');
    expect(params).toContain('s=abc');
    expect(params).toContain('c=Musica');
    expect(params).toContain('f=json');
  });

  it('url-encodes the username', () => {
    // Given a username with a reserved character
    const params = buildAuthParams({ username: 'a b&c', token: 't', salt: 's' });

    // When inspected
    // Then the username is form-encoded (space as +, reserved chars escaped)
    expect(params).toContain('u=a+b%26c');
  });
});

describe('parsePingResponse', () => {
  it('succeeds when the server reports ok', () => {
    // Given an ok ping response
    const payload = { 'subsonic-response': { status: 'ok', version: '1.16.1' } };

    // When parsed
    const result = parsePingResponse(payload);

    // Then it succeeds
    expect(result.ok).toBe(true);
  });

  it('fails with the server message when status is failed', () => {
    // Given a failed ping with an error message
    const payload = {
      'subsonic-response': {
        status: 'failed',
        error: { code: 40, message: 'Wrong username or password.' },
      },
    };

    // When parsed
    const result = parsePingResponse(payload);

    // Then it fails carrying that message
    expect(result).toEqual({ ok: false, error: 'Wrong username or password.' });
  });
});

describe('parseScanCount', () => {
  it('reads the scanned media count', () => {
    // Given a scan-status response with a count
    const payload = {
      'subsonic-response': { status: 'ok', scanStatus: { scanning: false, count: 1234 } },
    };

    // When parsed
    const result = parseScanCount(payload);

    // Then it yields the count
    expect(result).toEqual({ ok: true, value: 1234 });
  });

  it('fails when the count is missing', () => {
    // Given a response without a scan count
    const payload = { 'subsonic-response': { status: 'ok', scanStatus: { scanning: false } } };

    // When parsed
    const result = parseScanCount(payload);

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });
});

describe('parseSongsResponse', () => {
  it('maps songs to tracks with ms duration and an authed stream url', () => {
    // Given a search3 result with one song
    const payload = {
      'subsonic-response': {
        status: 'ok',
        searchResult3: {
          song: [
            {
              id: 's1',
              title: 'Track One',
              artist: 'Artist One',
              duration: 200,
              coverArt: 'c1',
              suffix: 'flac',
            },
          ],
        },
      },
    };

    // When parsed against a connection
    const result = parseSongsResponse(payload, makeConnection());

    // Then it yields a track with ms duration and a stream url carrying the token
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [track] = result.value;
    expect(track?.id).toBe('s1');
    expect(track?.title).toBe('Track One');
    expect(track?.artist).toBe('Artist One');
    expect(track?.durationMs).toBe(200_000);
    expect(track?.uri).toContain('/rest/stream.view?id=s1');
    expect(track?.uri).toContain('t=tok');
    expect(track?.lyricsUri).toContain('/rest/getLyricsBySongId.view');
    expect(track?.lyricsUri).toContain('id=s1');
    expect(track?.lyricsUri).toContain('title=Track+One');
    expect(track?.lyricsUri).toContain('artist=Artist+One');
    expect(track?.artworkUrl).toContain('/rest/getCoverArt.view?id=c1');
    expect(track?.artworkUrl).toContain('t=tok');
    expect(track?.format).toBe('FLAC');
  });

  it('leaves artwork undefined when the song has no cover art', () => {
    // Given a song without coverArt
    const payload = {
      'subsonic-response': {
        status: 'ok',
        searchResult3: { song: [{ id: 's1', title: 'Track One', duration: 200 }] },
      },
    };

    // When parsed
    const result = parseSongsResponse(payload, makeConnection());

    // Then the track carries no artwork url
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]?.artworkUrl).toBeUndefined();
  });

  it('returns an empty list when there are no songs', () => {
    // Given a result with an empty searchResult3
    const payload = { 'subsonic-response': { status: 'ok', searchResult3: {} } };

    // When parsed
    const result = parseSongsResponse(payload, makeConnection());

    // Then it succeeds with no tracks
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual([]);
  });

  it('fails when the response envelope is missing', () => {
    // Given a payload that is not a subsonic envelope
    const payload = { nope: true };

    // When it is parsed
    const result = parseSongsResponse(payload, makeConnection());

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });
});

describe('parsePlaylistsResponse', () => {
  it('maps playlist summaries from the Subsonic envelope', () => {
    // Given a getPlaylists response with one playlist
    const payload = {
      'subsonic-response': {
        status: 'ok',
        playlists: { playlist: [{ id: 'p1', name: 'Road trip', songCount: 12 }] },
      },
    };

    // When parsed
    const result = parsePlaylistsResponse(payload);

    // Then the server playlist summary is returned
    expect(result).toEqual({
      ok: true,
      value: [{ id: 'p1', name: 'Road trip', trackCount: 12 }],
    });
  });
});

describe('parsePlaylistResponse', () => {
  it('maps playlist entries and retains their positions', () => {
    // Given a playlist response with two songs
    const payload = {
      'subsonic-response': {
        status: 'ok',
        playlist: {
          entry: [
            { id: 's1', title: 'Song One', duration: 90 },
            { id: 's2', title: 'Song Two', duration: 120 },
          ],
        },
      },
    };

    // When parsed against a connection
    const result = parsePlaylistResponse(payload, makeConnection());

    // Then each track carries the server position needed for removal
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((track) => track.playlistEntryId)).toEqual(['0', '1']);
  });
});

describe('parseStarredTracksResponse', () => {
  it('maps starred Subsonic songs to tracks', () => {
    // Given a getStarred2 response containing one starred song
    const payload = {
      'subsonic-response': {
        status: 'ok',
        starred2: { song: [{ id: 's1', title: 'Song One', duration: 90 }] },
      },
    };

    // When parsed against a connection
    const result = parseStarredTracksResponse(payload, makeConnection());

    // Then the starred song is returned as a playable track
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((track) => track.id)).toEqual(['s1']);
  });
});

describe('parseRandomSongsResponse', () => {
  it('maps random songs to tracks', () => {
    // Given a getRandomSongs result with one song
    const payload = {
      'subsonic-response': {
        status: 'ok',
        randomSongs: { song: [{ id: 's9', title: 'Random One', duration: 90 }] },
      },
    };

    // When parsed against a connection
    const result = parseRandomSongsResponse(payload, makeConnection());

    // Then it yields the song as a track
    expect(result.ok && result.value.map((track) => track.id)).toEqual(['s9']);
  });
});

describe('parseSongsResponse replay gain', () => {
  function songsPayload(replayGain: Readonly<Record<string, number>>) {
    return {
      'subsonic-response': {
        status: 'ok',
        searchResult3: { song: [{ id: 's1', title: 'Song', replayGain }] },
      },
    };
  }

  it('carries the track replay gain in decibels', () => {
    // Given an OpenSubsonic song with track and album gain
    const payload = songsPayload({ trackGain: -6.2, albumGain: -5 });

    // When parsed
    const result = parseSongsResponse(payload, makeConnection());

    // Then the track gain is used
    expect(result.ok && result.value[0]?.gainDb).toBe(-6.2);
  });

  it('falls back to the server fallback gain when the track gain is missing', () => {
    // Given a song with only a fallback gain
    const payload = songsPayload({ fallbackGain: -4 });

    // When parsed
    const result = parseSongsResponse(payload, makeConnection());

    // Then the fallback gain is used
    expect(result.ok && result.value[0]?.gainDb).toBe(-4);
  });

  it('leaves the gain undefined when the server sends no replay gain', () => {
    // Given a plain Subsonic song
    const payload = songsPayload({});

    // When parsed
    const result = parseSongsResponse(payload, makeConnection());

    // Then the track has no gain
    expect(result.ok && result.value[0]?.gainDb).toBeUndefined();
  });
});
