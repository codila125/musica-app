import { describe, expect, it } from 'bun:test';

import { moveTrackNext, removeUpcomingTrack, stepQueue } from './queue.service';
import { makeQueue } from './test-helpers';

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

describe('moveTrackNext', () => {
  it('moves a selected track directly after the current track', () => {
    // Given a queue with the first track playing
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When track d is marked to play next
    const nextQueue = moveTrackNext(queue, 'a', 'd');

    // Then the selected track follows the current track and the rest keep their order
    expect(nextQueue.map((track) => track.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('leaves the queue unchanged when the current track is missing', () => {
    // Given a queue without the current track
    const queue = makeQueue(['a', 'b', 'c']);

    // When another track is marked to play next
    const nextQueue = moveTrackNext(queue, 'gone', 'c');

    // Then the queue remains unchanged
    expect(nextQueue).toBe(queue);
  });

  it('leaves a track in place when it is already next', () => {
    // Given a queue where the selected track already follows the current track
    const queue = makeQueue(['a', 'b', 'c']);

    // When the selected track is marked to play next
    const nextQueue = moveTrackNext(queue, 'a', 'b');

    // Then the original queue is reused
    expect(nextQueue).toBe(queue);
  });

  it('moves a previous track after the current track', () => {
    // Given a queue with track c playing
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When track a is marked to play next
    const nextQueue = moveTrackNext(queue, 'c', 'a');

    // Then track a follows the current track and b and d retain their order
    expect(nextQueue.map((track) => track.id)).toEqual(['b', 'c', 'a', 'd']);
  });
});

describe('removeUpcomingTrack', () => {
  it('removes an upcoming track and keeps the remaining order', () => {
    // Given a queue with a current track and two upcoming tracks
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When track c is removed from Up Next
    const nextQueue = removeUpcomingTrack(queue, 'a', 'c');

    // Then the current track and other upcoming tracks remain in order
    expect(nextQueue.map((track) => track.id)).toEqual(['a', 'b', 'd']);
  });

  it('keeps the queue unchanged when the current track is selected', () => {
    // Given a queue with a current track and one upcoming track
    const queue = makeQueue(['a', 'b']);

    // When the current track is removed from Up Next
    const nextQueue = removeUpcomingTrack(queue, 'a', 'a');

    // Then the queue remains unchanged
    expect(nextQueue).toBe(queue);
  });

  it('keeps the queue unchanged when the current track is missing', () => {
    // Given a queue without its current track
    const queue = makeQueue(['a', 'b']);

    // When an upcoming track is removed
    const nextQueue = removeUpcomingTrack(queue, 'gone', 'b');

    // Then the queue remains unchanged
    expect(nextQueue).toBe(queue);
  });
});
