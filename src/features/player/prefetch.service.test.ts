import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';

import { tracksToPrefetch } from './prefetch.service';
import { makeQueue } from './test-helpers';

describe('tracksToPrefetch', () => {
  it('picks the tracks just ahead of the current one', () => {
    // Given a queue with room ahead of the current track
    const queue = makeQueue(['a', 'b', 'c', 'd'], 'https://host/');

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'a', 2);

    // Then it takes the next two in order
    expect(ahead.map((track) => track.id)).toEqual(['b', 'c']);
  });

  it('takes what remains near the end of the queue', () => {
    // Given only one track left after the current one
    const queue = makeQueue(['a', 'b'], 'https://host/');

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'a', 2);

    // Then it takes only that track
    expect(ahead.map((track) => track.id)).toEqual(['b']);
  });

  it('picks nothing on the last track', () => {
    // Given the current track is last
    const queue = makeQueue(['a', 'b'], 'https://host/');

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'b', 2);

    // Then there is nothing ahead
    expect(ahead).toEqual([]);
  });

  it('picks nothing when the current track left the queue', () => {
    // Given a current track absent from the queue
    const queue = makeQueue(['a', 'b'], 'https://host/');

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'gone', 2);

    // Then there is nothing to prefetch
    expect(ahead).toEqual([]);
  });

  it('skips tracks that are already local files', () => {
    // Given a queue where the next track is on-device
    const queue: readonly Track[] = [
      { id: 'a', uri: 'https://host/a.mp3', title: 'a', durationMs: 1000 },
      { id: 'b', uri: 'file:///music/b.mp3', title: 'b', durationMs: 1000 },
      { id: 'c', uri: 'https://host/c.mp3', title: 'c', durationMs: 1000 },
    ];

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'a', 2);

    // Then the local track is left alone
    expect(ahead.map((track) => track.id)).toEqual(['c']);
  });
});

describe('prefetch resource policy', () => {
  it('avoids fetching upcoming audio while repeating the current track', () => {
    // Given a remote queue in repeat mode
    const queue = makeQueue(['current', 'next'], 'https://host/');

    // When lookahead is planned
    const ahead = tracksToPrefetch(queue, 'current', {
      count: 1,
      playbackMode: 'repeat',
      isAllowed: true,
    });

    // Then no speculative download is requested
    expect(ahead).toEqual([]);
  });

  it('avoids downloads on disallowed networks', () => {
    // Given remote audio and a cellular or disabled prefetch policy
    const queue = makeQueue(['current', 'next'], 'https://host/');

    // When lookahead is planned
    const ahead = tracksToPrefetch(queue, 'current', {
      count: 1,
      playbackMode: 'normal',
      isAllowed: false,
    });

    // Then playback can stream without downloading extra songs
    expect(ahead).toEqual([]);
  });

  it('skips lossless and oversized speculative audio', () => {
    // Given expensive upcoming tracks
    const queue = [
      makeQueue(['current'], 'https://host/')[0],
      { ...makeQueue(['lossless'], 'https://host/')[0], format: 'FLAC' },
      { ...makeQueue(['long'], 'https://host/')[0], durationMs: 3_600_000 },
    ];

    // When lookahead is planned
    const ahead = tracksToPrefetch(queue, 'current', {
      count: 2,
      playbackMode: 'normal',
      isAllowed: true,
    });

    // Then neither exceeds the speculative transfer policy
    expect(ahead).toEqual([]);
  });
});

describe('allowed prefetch', () => {
  it('fetches one affordable upcoming track when allowed', () => {
    // Given a normal queue on an allowed network
    const queue = makeQueue(['current', 'next'], 'https://host/');

    // When the policy permits lookahead
    const ahead = tracksToPrefetch(queue, 'current', {
      count: 1,
      playbackMode: 'normal',
      isAllowed: true,
    });

    // Then it includes the next track
    expect(ahead.map((track) => track.id)).toEqual(['next']);
  });
});
