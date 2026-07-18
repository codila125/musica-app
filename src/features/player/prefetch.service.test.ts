import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';

import { tracksToPrefetch } from './prefetch.service';

function makeQueue(ids: readonly string[]): readonly Track[] {
  return ids.map((id) => ({ id, uri: `https://host/${id}.mp3`, title: id, durationMs: 1000 }));
}

describe('tracksToPrefetch', () => {
  it('picks the tracks just ahead of the current one', () => {
    // Given a queue with room ahead of the current track
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'a', 2);

    // Then it takes the next two in order
    expect(ahead.map((track) => track.id)).toEqual(['b', 'c']);
  });

  it('takes what remains near the end of the queue', () => {
    // Given only one track left after the current one
    const queue = makeQueue(['a', 'b']);

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'a', 2);

    // Then it takes only that track
    expect(ahead.map((track) => track.id)).toEqual(['b']);
  });

  it('picks nothing on the last track', () => {
    // Given the current track is last
    const queue = makeQueue(['a', 'b']);

    // When choosing what to prefetch
    const ahead = tracksToPrefetch(queue, 'b', 2);

    // Then there is nothing ahead
    expect(ahead).toEqual([]);
  });

  it('picks nothing when the current track left the queue', () => {
    // Given a current track absent from the queue
    const queue = makeQueue(['a', 'b']);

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
