import { describe, expect, it } from 'bun:test';

import {
  buildAuthHeader,
  parseAuthResponse,
  parseCountResponse,
  parseItemsResponse,
  parsePlaylistsResponse,
} from './jellyfin.service';
import type { JellyfinConnection } from './jellyfin.types';

function makeConnection(overrides: Partial<JellyfinConnection> = {}): JellyfinConnection {
  return {
    serverUrl: 'https://jf.example.com',
    userId: 'user-1',
    token: 'tok-1',
    deviceId: 'dev-1',
    ...overrides,
  };
}

describe('buildAuthHeader', () => {
  it('includes client identity without a token', () => {
    // Given a device id and no token
    const header = buildAuthHeader({ deviceId: 'dev-1' });

    // When inspected
    // Then it carries the MediaBrowser client fields and no Token
    expect(header).toContain('MediaBrowser');
    expect(header).toContain('Client="Musica"');
    expect(header).toContain('DeviceId="dev-1"');
    expect(header).not.toContain('Token=');
  });

  it('appends the token when one is provided', () => {
    // Given a device id and a token
    const header = buildAuthHeader({ deviceId: 'dev-1', token: 'abc123' });

    // When inspected
    // Then the token is present
    expect(header).toContain('Token="abc123"');
  });
});

describe('parseAuthResponse', () => {
  it('extracts token and userId from a valid payload', () => {
    // Given a well-formed auth response
    const payload = { AccessToken: 'tok', User: { Id: 'user-9' } };

    // When parsed
    const result = parseAuthResponse(payload);

    // Then it yields the token and userId
    expect(result).toEqual({ ok: true, value: { token: 'tok', userId: 'user-9' } });
  });

  it('fails when the token is missing', () => {
    // Given a payload without an access token
    const payload = { User: { Id: 'user-9' } };

    // When parsed
    const result = parseAuthResponse(payload);

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });
});

describe('parseCountResponse', () => {
  it('reads the total record count', () => {
    // Given an items response with a total count
    const payload = { Items: [], TotalRecordCount: 42 };

    // When parsed
    const result = parseCountResponse(payload);

    // Then it yields the count
    expect(result).toEqual({ ok: true, value: 42 });
  });

  it('fails when the count field is absent', () => {
    // Given a payload with no count
    const payload = { Items: [] };

    // When parsed
    const result = parseCountResponse(payload);

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });
});

describe('parseItemsResponse', () => {
  it('maps items to tracks with duration and a token-authed stream url', () => {
    // Given an Items payload with one audio item
    const payload = {
      Items: [
        {
          Id: 'a1',
          Name: 'Song One',
          Artists: ['Artist One', 'Artist Two'],
          RunTimeTicks: 2_400_000_000,
          Container: 'flac',
          ImageTags: { Primary: 'hash' },
        },
      ],
    };

    // When parsed against a connection
    const result = parseItemsResponse(payload, makeConnection());

    // Then it yields a track with ms duration and a stream url carrying the token
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [track] = result.value;
    expect(track?.id).toBe('a1');
    expect(track?.title).toBe('Song One');
    expect(track?.artist).toBe('Artist One, Artist Two');
    expect(track?.durationMs).toBe(240_000);
    expect(track?.uri).toContain('/Audio/a1/stream');
    expect(track?.uri).toContain('ApiKey=tok-1');
    expect(track?.lyricsUri).toContain('/Audio/a1/Lyrics');
    expect(track?.lyricsUri).toContain('ApiKey=tok-1');
    expect(track?.artworkUrl).toContain('/Items/a1/Images/Primary');
    expect(track?.artworkUrl).toContain('ApiKey=tok-1');
    expect(track?.format).toBe('FLAC');
  });

  it('leaves artwork undefined when the item has no primary image', () => {
    // Given an item without ImageTags
    const payload = { Items: [{ Id: 'a1', Name: 'Song One', RunTimeTicks: 0 }] };

    // When parsed
    const result = parseItemsResponse(payload, makeConnection());

    // Then the track carries no artwork url
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]?.artworkUrl).toBeUndefined();
  });

  it('skips the lyrics endpoint when Jellyfin reports the item has none', () => {
    // Given an item flagged as having no lyrics
    const payload = { Items: [{ Id: 'a1', Name: 'Song One', RunTimeTicks: 0, HasLyrics: false }] };

    // When parsed
    const result = parseItemsResponse(payload, makeConnection());

    // Then the track carries no lyrics url
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]?.lyricsUri).toBeUndefined();
  });

  it('skips items missing an id or name', () => {
    // Given a payload with one valid and two malformed items
    const payload = {
      Items: [{ Id: 'a1', Name: 'Good', RunTimeTicks: 0 }, { Id: 'a2' }, { Name: 'No Id' }],
    };

    // When parsed
    const result = parseItemsResponse(payload, makeConnection());

    // Then only the valid item survives
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((track) => track.id)).toEqual(['a1']);
  });

  it('fails when the payload shape is unexpected', () => {
    // Given a payload without an Items array
    const payload = { nope: true };

    // When it is parsed
    const result = parseItemsResponse(payload, makeConnection());

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });

  it('keeps playlist entry ids for removing individual playlist songs', () => {
    // Given a playlist item with its Jellyfin entry id
    const payload = {
      Items: [{ Id: 'a1', PlaylistItemId: 'entry-1', Name: 'Song One' }],
    };

    // When parsed
    const result = parseItemsResponse(payload, makeConnection());

    // Then the track retains the entry id separately from its library id
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]).toMatchObject({ id: 'a1', playlistEntryId: 'entry-1' });
  });
});

describe('parsePlaylistsResponse', () => {
  it('maps Jellyfin playlist summaries', () => {
    // Given a playlist response with one server playlist
    const payload = {
      Items: [{ Id: 'p1', Name: 'Road trip', ChildCount: 12 }],
      TotalRecordCount: 1,
    };

    // When parsed
    const result = parsePlaylistsResponse(payload);

    // Then the summary exposes the server id, name and track count
    expect(result).toEqual({
      ok: true,
      value: [{ id: 'p1', name: 'Road trip', trackCount: 12 }],
    });
  });
});

describe('parseItemsResponse normalization gain', () => {
  it('carries the item normalization gain in decibels', () => {
    // Given an item that Jellyfin has analysed for loudness
    const payload = { Items: [{ Id: 'a1', Name: 'Loud Song', NormalizationGain: -7.5 }] };

    // When parsed
    const result = parseItemsResponse(payload, makeConnection());

    // Then the track carries that gain
    expect(result.ok && result.value[0]?.gainDb).toBe(-7.5);
  });

  it('leaves the gain undefined for an item without loudness data', () => {
    // Given an item Jellyfin has not analysed
    const payload = { Items: [{ Id: 'a1', Name: 'Song', NormalizationGain: null }] };

    // When parsed
    const result = parseItemsResponse(payload, makeConnection());

    // Then the track has no gain
    expect(result.ok && result.value[0]?.gainDb).toBeUndefined();
  });
});
