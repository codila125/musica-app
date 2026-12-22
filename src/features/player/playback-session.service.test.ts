import { describe, expect, it, spyOn } from 'bun:test';

import {
  findSessionTrack,
  type PlaybackSession,
  parsePlaybackSession,
  shouldSaveProgress,
} from './playback-session.service';
import { makeQueue } from './test-helpers';

function makeSession(overrides: Partial<PlaybackSession> = {}): PlaybackSession {
  return { sourceKey: 'jellyfin', trackId: 'b', positionSeconds: 42, ...overrides };
}

describe('parsePlaybackSession', () => {
  it('reads a stored session back', () => {
    // Given a session stored as JSON
    const raw = JSON.stringify(makeSession());

    // When it is parsed
    const session = parsePlaybackSession(raw);

    // Then the same session comes back
    expect(session).toEqual(makeSession());
  });

  it('keeps a session whose source key is null', () => {
    // Given a session played from the unnamed default source
    const raw = JSON.stringify(makeSession({ sourceKey: null }));

    // When it is parsed
    const session = parsePlaybackSession(raw);

    // Then the null source key survives
    expect(session?.sourceKey).toBeNull();
  });

  it('returns null when nothing is stored', () => {
    // Given no stored session

    // When it is parsed
    const session = parsePlaybackSession(null);

    // Then there is nothing to restore
    expect(session).toBeNull();
  });

  it('returns null for malformed JSON', () => {
    // Given a corrupted stored value
    const raw = '{not json';
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When it is parsed
    const session = parsePlaybackSession(raw);

    // Then there is nothing to restore and the corruption is reported
    expect(session).toBeNull();
    expect(warning).toHaveBeenCalledWith(
      'Ignoring an unreadable playback session',
      expect.any(SyntaxError),
    );
    warning.mockRestore();
  });

  it('returns null when a field has the wrong type', () => {
    // Given a stored session with a non-numeric position
    const raw = JSON.stringify({ sourceKey: 'jellyfin', trackId: 'b', positionSeconds: 'soon' });

    // When it is parsed
    const session = parsePlaybackSession(raw);

    // Then there is nothing to restore
    expect(session).toBeNull();
  });
});

describe('shouldSaveProgress', () => {
  it('saves once playback has moved ten seconds past the last save', () => {
    // Given progress last saved at 30 seconds

    // When playback reaches 40 seconds
    const isDue = shouldSaveProgress(30, 40);

    // Then the position is due to be saved
    expect(isDue).toBe(true);
  });

  it('skips saving while playback is close to the last save', () => {
    // Given progress last saved at 30 seconds

    // When playback reaches 35 seconds
    const isDue = shouldSaveProgress(30, 35);

    // Then no save is needed yet
    expect(isDue).toBe(false);
  });

  it('saves after a seek backwards', () => {
    // Given progress last saved at 120 seconds

    // When the listener seeks back to 5 seconds
    const isDue = shouldSaveProgress(120, 5);

    // Then the new position is saved
    expect(isDue).toBe(true);
  });
});

describe('findSessionTrack', () => {
  it('finds the saved track in its source queue', () => {
    // Given the saved track's source queue
    const queues = new Map([['jellyfin', { tracks: makeQueue(['a', 'b', 'c']) }]]);

    // When the session track is looked up
    const track = findSessionTrack(makeSession(), queues);

    // Then the saved track is found
    expect(track?.id).toBe('b');
  });

  it('ignores a queue from another source', () => {
    // Given only another source has a queue holding the same track id
    const queues = new Map([['subsonic', { tracks: makeQueue(['b']) }]]);

    // When the session track is looked up
    const track = findSessionTrack(makeSession(), queues);

    // Then nothing is restored from the wrong source
    expect(track).toBeNull();
  });

  it('returns null when the saved track is no longer in the queue', () => {
    // Given the saved source's queue without the saved track
    const queues = new Map([['jellyfin', { tracks: makeQueue(['a', 'c']) }]]);

    // When the session track is looked up
    const track = findSessionTrack(makeSession(), queues);

    // Then there is nothing to restore
    expect(track).toBeNull();
  });
});
