import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';

import { stepQueue } from './queue.service';

function makeQueue(ids: readonly string[]): readonly Track[] {
  return ids.map((id) => ({ id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 }));
}

describe('stepQueue', () => {
  it('moves to the following track', () => {
    // Given a queue positioned before the last track
    const queue = makeQueue(['a', 'b', 'c']);

    // When stepping forward
    const next = stepQueue(queue, 'a', 1);

    // Then it lands on the next track
    expect(next?.id).toBe('b');
  });

  it('moves to the preceding track', () => {
    // Given a queue positioned after the first track
    const queue = makeQueue(['a', 'b', 'c']);

    // When stepping backward
    const previous = stepQueue(queue, 'b', -1);

    // Then it lands on the previous track
    expect(previous?.id).toBe('a');
  });

  it('stops at the end of the queue', () => {
    // Given a queue on its last track
    const queue = makeQueue(['a', 'b']);

    // When stepping forward
    const next = stepQueue(queue, 'b', 1);

    // Then there is nothing to play
    expect(next).toBeNull();
  });

  it('stops at the start of the queue', () => {
    // Given a queue on its first track
    const queue = makeQueue(['a', 'b']);

    // When stepping backward
    const previous = stepQueue(queue, 'a', -1);

    // Then there is nothing to play
    expect(previous).toBeNull();
  });

  it('finds nothing when the current track left the queue', () => {
    // Given a current track absent from the queue
    const queue = makeQueue(['a', 'b']);

    // When stepping forward
    const next = stepQueue(queue, 'gone', 1);

    // Then there is nothing to play
    expect(next).toBeNull();
  });
});
