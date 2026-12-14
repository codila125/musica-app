import { describe, expect, it } from 'bun:test';

import {
  continueQueue,
  createRoundDrawer,
  extendWithRounds,
  hasNextTrack,
  moveTrackNext,
  moveTrackToIndex,
  moveUpcomingTrack,
  nextRoundTracks,
  removeUpcomingTrack,
  splitQueueAt,
  stepQueue,
  tracksMatch,
} from './queue.service';
import { makeQueue, makeTrack } from './test-helpers';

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

describe('splitQueueAt', () => {
  it('splits the queue into the tracks before and after the current track', () => {
    // Given a queue with a middle track playing
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When the queue is split at the playing track
    const { before, after } = splitQueueAt(queue, 'b');

    // Then the tracks keep their order on each side
    expect(before.map((track) => track.id)).toEqual(['a']);
    expect(after.map((track) => track.id)).toEqual(['c', 'd']);
  });

  it('has nothing on either side when the current track left the queue', () => {
    // Given a current track absent from the queue
    const queue = makeQueue(['a', 'b']);

    // When the queue is split at it
    const sides = splitQueueAt(queue, 'gone');

    // Then nothing comes before or after it
    expect(sides).toEqual({ before: [], after: [] });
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

describe('moveUpcomingTrack', () => {
  it('moves a track to its requested position after the current track', () => {
    // Given a queue with one current track and three upcoming tracks
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When track d is moved to the start of Up Next
    const nextQueue = moveUpcomingTrack(queue, 'a', { trackIdToMove: 'd', targetIndex: 0 });

    // Then it is first while the remaining tracks keep their order
    expect(nextQueue.map((track) => track.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('keeps the queue unchanged when the selected track is not upcoming', () => {
    // Given a queue with a previous track, a current track and two upcoming tracks
    const queue = makeQueue(['a', 'b', 'c', 'd']);

    // When the previous track is moved to Up Next
    const nextQueue = moveUpcomingTrack(queue, 'c', { trackIdToMove: 'a', targetIndex: 0 });

    // Then the queue remains unchanged
    expect(nextQueue).toBe(queue);
  });
});

describe('moveTrackToIndex', () => {
  it('moves a selected track while keeping the other tracks in order', () => {
    // Given an ordered list of three tracks
    const tracks = makeQueue(['a', 'b', 'c']);

    // When track c is moved to the start
    const nextTracks = moveTrackToIndex(tracks, 'c', 0);

    // Then the other tracks retain their order
    expect(nextTracks.map((track) => track.id)).toEqual(['c', 'a', 'b']);
  });

  it('keeps the original list when the target index is out of range', () => {
    // Given an ordered list of two tracks
    const tracks = makeQueue(['a', 'b']);

    // When track a is moved beyond the list
    const nextTracks = moveTrackToIndex(tracks, 'a', 2);

    // Then the original list is reused
    expect(nextTracks).toBe(tracks);
  });
});

describe('continueQueue', () => {
  // A random source that makes the Fisher-Yates shuffle keep the original order.
  const keepOrder = (): number => 0.99;

  it('starts a new round of the other source tracks after the last track', () => {
    // Given the last track of the queue playing
    const tracks = makeQueue(['a', 'b', 'c']);
    const queue = makeQueue(['b', 'c']);

    // When the queue is continued
    const nextQueue = continueQueue(queue, tracks, { currentTrackId: 'c', random: keepOrder });

    // Then the current track is followed by every other source track
    expect(nextQueue.map((track) => track.id)).toEqual(['c', 'a', 'b']);
  });

  it('shuffles the new round', () => {
    // Given the last track of the queue playing
    const tracks = makeQueue(['a', 'b', 'c']);

    // When the queue is continued with a random source that swaps tracks
    const nextQueue = continueQueue(tracks, tracks, { currentTrackId: 'c', random: () => 0 });

    // Then the new round follows the shuffled order
    expect(nextQueue.map((track) => track.id)).toEqual(['c', 'b', 'a']);
  });

  it('keeps the queue while upcoming tracks remain', () => {
    // Given a queue with a track after the current one
    const queue = makeQueue(['a', 'b']);

    // When the queue is continued
    const nextQueue = continueQueue(queue, queue, { currentTrackId: 'a', random: keepOrder });

    // Then the original queue is reused
    expect(nextQueue).toBe(queue);
  });

  it('keeps the queue when the source has no other tracks', () => {
    // Given a single-track source on its only track
    const queue = makeQueue(['a']);

    // When the queue is continued
    const nextQueue = continueQueue(queue, queue, { currentTrackId: 'a', random: keepOrder });

    // Then the original queue is reused
    expect(nextQueue).toBe(queue);
  });

  it('keeps the queue when the current track left it', () => {
    // Given a current track absent from the queue
    const queue = makeQueue(['a', 'b']);

    // When the queue is continued
    const nextQueue = continueQueue(queue, queue, { currentTrackId: 'gone', random: keepOrder });

    // Then the original queue is reused
    expect(nextQueue).toBe(queue);
  });
});

describe('nextRoundTracks', () => {
  it('offers the other source tracks on the last track', () => {
    // Given the last track of the queue playing
    const tracks = makeQueue(['a', 'b', 'c']);

    // When asking what a new round would play
    const roundTracks = nextRoundTracks(tracks, tracks, 'c');

    // Then every other source track is offered
    expect(roundTracks.map((track) => track.id)).toEqual(['a', 'b']);
  });

  it('offers nothing while upcoming tracks remain', () => {
    // Given a queue with a track after the current one
    const queue = makeQueue(['a', 'b']);

    // When asking what a new round would play
    const roundTracks = nextRoundTracks(queue, queue, 'a');

    // Then no new round is needed yet
    expect(roundTracks).toEqual([]);
  });
});

describe('hasNextTrack', () => {
  it('has a next track while upcoming tracks remain', () => {
    // Given a queue with a track after the current one
    const queue = makeQueue(['a', 'b']);

    // When checking for a next track
    const hasNext = hasNextTrack(queue, queue, 'a');

    // Then one is available
    expect(hasNext).toBe(true);
  });

  it('has a next track on the last track when a new round can start', () => {
    // Given the last track of a multi-track source playing
    const tracks = makeQueue(['a', 'b']);

    // When checking for a next track
    const hasNext = hasNextTrack(tracks, tracks, 'b');

    // Then the new round provides one
    expect(hasNext).toBe(true);
  });

  it('has no next track for a single-track source', () => {
    // Given the only track of a source playing
    const tracks = makeQueue(['a']);

    // When checking for a next track
    const hasNext = hasNextTrack(tracks, tracks, 'a');

    // Then none is available
    expect(hasNext).toBe(false);
  });

  it('has no next track before anything plays', () => {
    // Given a queue with no current track
    const tracks = makeQueue(['a', 'b']);

    // When checking for a next track
    const hasNext = hasNextTrack(tracks, tracks, null);

    // Then none is available
    expect(hasNext).toBe(false);
  });
});

describe('tracksMatch', () => {
  it('treats identical tracks as equal', () => {
    // Given two separately built but identical track lists
    const left = makeQueue(['a', 'b']);
    const right = makeQueue(['a', 'b']);

    // When they are compared
    const isMatch = tracksMatch(left, right);

    // Then they match
    expect(isMatch).toBe(true);
  });

  it('treats an artist change as a different track', () => {
    // Given the same track before and after its artist changed
    const track = makeTrack('a');
    const left = [{ ...track, artist: 'Old Band' }] as const;
    const right = [{ ...track, artist: 'New Band' }] as const;

    // When they are compared
    const isMatch = tracksMatch(left, right);

    // Then they do not match
    expect(isMatch).toBe(false);
  });
});

describe('createRoundDrawer', () => {
  // A random source that makes the Fisher-Yates shuffle keep the original order.
  const keepOrder = (): number => 0.99;

  it('continues a queue with a round of the other source tracks from its last track', () => {
    // Given a queue of three source tracks
    const tracks = makeQueue(['a', 'b', 'c']);
    const drawRound = createRoundDrawer(keepOrder);

    // When the round after it is drawn
    const round = drawRound(tracks, tracks);

    // Then it starts at the last track and plays every other source track
    expect(round.map((track) => track.id)).toEqual(['c', 'a', 'b']);
  });

  it('draws each round once per queue order', () => {
    // Given a round already drawn after a queue
    const tracks = makeQueue(['a', 'b', 'c']);
    const drawRound = createRoundDrawer();
    const drawn = drawRound(tracks, tracks);

    // When the round after the same queue is asked for again
    const again = drawRound(tracks, tracks);

    // Then the same round is returned
    expect(again).toBe(drawn);
  });

  it('returns the queue itself when no other source track can follow', () => {
    // Given a single-track source
    const tracks = makeQueue(['a']);
    const drawRound = createRoundDrawer(keepOrder);

    // When the round after it is drawn
    const round = drawRound(tracks, tracks);

    // Then no round follows
    expect(round).toBe(tracks);
  });
});

describe('extendWithRounds', () => {
  const keepOrder = (): number => 0.99;

  it('appends rounds drawn one after another until the queue reaches the length', () => {
    // Given a two-track queue
    const tracks = makeQueue(['a', 'b']);
    const drawRound = createRoundDrawer(keepOrder);

    // When it is extended to five tracks
    const extended = extendWithRounds(tracks, 5, (basis) => drawRound(basis, tracks));

    // Then each following round continues from the end of the one before
    expect(extended.map((track) => track.id)).toEqual(['a', 'b', 'a', 'b', 'a']);
  });

  it('stops when no round follows', () => {
    // Given a single-track queue
    const tracks = makeQueue(['a']);
    const drawRound = createRoundDrawer(keepOrder);

    // When it is extended to five tracks
    const extended = extendWithRounds(tracks, 5, (basis) => drawRound(basis, tracks));

    // Then only the queue itself remains
    expect(extended).toBe(tracks);
  });

  it('keeps a queue that already reaches the length', () => {
    // Given a three-track queue
    const tracks = makeQueue(['a', 'b', 'c']);
    const drawRound = createRoundDrawer(keepOrder);

    // When it is extended to two tracks
    const extended = extendWithRounds(tracks, 2, (basis) => drawRound(basis, tracks));

    // Then the queue is reused
    expect(extended).toBe(tracks);
  });
});
