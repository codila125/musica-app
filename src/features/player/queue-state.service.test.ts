import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';

import {
  changeQueueMode,
  createQueue,
  extendQueue,
  type QueueList,
  type QueueState,
  startQueue,
  updateQueue,
} from './queue-state.service';
import { makeQueue, makeTrack } from './test-helpers';

function makeList(ids: readonly string[], overrides: Partial<QueueList> = {}): QueueList {
  return {
    tracks: makeQueue(ids),
    playbackMode: 'normal',
    isRandom: false,
    isPassing: false,
    hasMore: false,
    ...overrides,
  };
}

/** A shuffled queue whose order is known. */
function makeShuffled(order: readonly string[]): QueueState {
  const list = makeList([...order].sort(), { playbackMode: 'shuffle' });
  return { ...createQueue(list), playbackTracks: makeQueue(order) };
}

function idsOf(tracks: readonly Track[]): readonly string[] {
  return tracks.map((track) => track.id);
}

describe('createQueue', () => {
  it('plays a song that is in the playlist twice only once', () => {
    // Given a playlist with the same song at both ends
    const list = makeList(['a', 'b', 'a']);

    // When its queue is made
    const queue = createQueue(list);

    // Then the song has one place, so playback cannot jump back to it and loop
    expect(idsOf(queue.playbackTracks)).toEqual(['a', 'b']);
  });

  it('keeps the order the Shuffle button made in shuffle mode', () => {
    // Given a list that was mixed already
    const ids = ['d', 'a', 'e', 'b', 'c', 'h', 'f', 'g'];
    const list = makeList(ids, { playbackMode: 'shuffle', isRandom: true });

    // When its queue is made
    const queue = createQueue(list);

    // Then it is not mixed again
    expect(idsOf(queue.playbackTracks)).toEqual(ids);
  });
});

describe('updateQueue in shuffle mode', () => {
  it('keeps heard songs behind the playing one when the next page loads', () => {
    // Given a shuffled queue with two songs heard and the third playing
    const queue = makeShuffled(['c', 'a', 'd', 'b']);

    // When the page has loaded two more songs
    const list = makeList(['a', 'b', 'c', 'd', 'e', 'f'], { playbackMode: 'shuffle' });
    const next = updateQueue(queue, list, 'd');

    // Then the order so far stays and only the new songs come after it
    expect(idsOf(next.playbackTracks).slice(0, 4)).toEqual(['c', 'a', 'd', 'b']);
    expect(idsOf(next.playbackTracks).slice(4).sort()).toEqual(['e', 'f']);
  });

  it('keeps every song when the page starts again from its first ones', () => {
    // Given a shuffled queue of four songs
    const queue = makeShuffled(['c', 'a', 'd', 'b']);

    // When closing a search leaves only the first two loaded
    const list = makeList(['a', 'b'], { playbackMode: 'shuffle', hasMore: true });

    // Then nothing leaves the queue
    expect(updateQueue(queue, list, 'a')).toBe(queue);
  });

  it('drops a song that was removed from the page', () => {
    // Given a shuffled queue
    const queue = makeShuffled(['c', 'a', 'd', 'b']);

    // When one of its songs is deleted from the playlist
    const next = updateQueue(queue, makeList(['a', 'c', 'd'], { playbackMode: 'shuffle' }), 'a');

    // Then only that song is gone
    expect(idsOf(next.playbackTracks)).toEqual(['c', 'a', 'd']);
  });
});

describe('updateQueue while something plays', () => {
  it('keeps the queue when a search shows other songs', () => {
    // Given the first of three songs playing
    const queue = createQueue(makeList(['a', 'b', 'c']));

    // When a search finds only the last one
    const next = updateQueue(queue, makeList(['c'], { isPassing: true }), 'a');

    // Then the queue plays on as it was
    expect(idsOf(next.playbackTracks)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the queue when the page empties while it reloads', () => {
    // Given the first of two songs playing
    const queue = createQueue(makeList(['a', 'b']));

    // When the page is empty for a moment
    const next = updateQueue(queue, makeList([], { isPassing: true }), 'a');

    // Then the queue plays on as it was
    expect(idsOf(next.playbackTracks)).toEqual(['a', 'b']);
  });

  it('keeps a removed song out of the queue when the next page loads', () => {
    // Given a queue from which the listener removed b
    const queue: QueueState = {
      ...createQueue(makeList(['a', 'b', 'c'])),
      playbackTracks: makeQueue(['a', 'c']),
    };

    // When the page loads another song
    const next = updateQueue(queue, makeList(['a', 'b', 'c', 'd']), 'a');

    // Then b stays out
    expect(idsOf(next.playbackTracks)).toEqual(['a', 'c', 'd']);
  });

  it('follows the new order when the page is sorted', () => {
    // Given the middle of three songs playing, with a song from elsewhere up next
    const queue: QueueState = {
      ...createQueue(makeList(['a', 'b', 'c'])),
      playbackTracks: makeQueue(['a', 'b', 'guest', 'c']),
    };

    // When the page is sorted the other way
    const next = updateQueue(queue, makeList(['c', 'b', 'a']), 'b');

    // Then the songs to come follow it, after the one that was lined up
    expect(idsOf(next.playbackTracks)).toEqual(['c', 'b', 'guest', 'a']);
  });

  it('takes the page as it is when nothing of it plays', () => {
    // Given a queue that does not play
    const queue = createQueue(makeList(['a', 'b']));

    // When the page shows other songs
    const next = updateQueue(queue, makeList(['c', 'd']), null);

    // Then they are the queue
    expect(idsOf(next.playbackTracks)).toEqual(['c', 'd']);
  });
});

describe('changeQueueMode', () => {
  it('plays every other song after the current one when shuffle starts', () => {
    // Given the third of five songs playing in order
    const queue = createQueue(makeList(['a', 'b', 'c', 'd', 'e']));

    // When shuffle is turned on
    const next = changeQueueMode(queue, 'shuffle', 'c');

    // Then none of the others is skipped
    expect(next.playbackTracks[0]?.id).toBe('c');
    expect(idsOf(next.playbackTracks).slice(1).sort()).toEqual(['a', 'b', 'd', 'e']);
  });

  it('keeps the shuffled order when repeat is turned on', () => {
    // Given a shuffled queue
    const queue = makeShuffled(['c', 'a', 'd', 'b']);

    // When repeat is turned on
    const next = changeQueueMode(queue, 'repeat', 'a');

    // Then the order is still there for when it ends
    expect(next.playbackTracks).toBe(queue.playbackTracks);
  });

  it('leaves out the songs drawn for shuffle when the listed order returns', () => {
    // Given a shuffled queue that was topped up from the library
    const queue = extendQueue(makeShuffled(['b', 'a']), makeQueue(['x', 'y']), 50);

    // When normal mode returns
    const next = changeQueueMode(queue, 'normal', 'b');

    // Then only the page's own songs play
    expect(idsOf(next.playbackTracks)).toEqual(['a', 'b']);
  });
});

describe('startQueue', () => {
  it('skips no song when one is picked in shuffle mode', () => {
    // Given the first of four shuffled songs playing
    const queue = makeShuffled(['c', 'a', 'd', 'b']);

    // When the last one is picked
    const next = startQueue(queue, makeTrack('b'), 'c');

    // Then it comes next and the others still wait
    expect(idsOf(next.playbackTracks)).toEqual(['c', 'b', 'a', 'd']);
  });

  it('plays from the search when a found song is picked', () => {
    // Given a search that was held back while the first song played
    const found = makeList(['x', 'y'], { isPassing: true });
    const queue = updateQueue(createQueue(makeList(['a', 'b'])), found, 'a');

    // When a found song is picked
    const next = startQueue(queue, makeTrack('y'), 'a');

    // Then the found songs are the queue
    expect(idsOf(next.playbackTracks)).toEqual(['x', 'y']);
  });
});

describe('extendQueue', () => {
  it('adds only songs that are not in the queue yet', () => {
    // Given a shuffled queue of two songs
    const queue = makeShuffled(['b', 'a']);

    // When songs are drawn that it partly has, one of them twice
    const next = extendQueue(queue, makeQueue(['a', 'x', 'x', 'b', 'y', 'z']), 2);

    // Then the first new ones are added once
    expect(idsOf(next.playbackTracks)).toEqual(['b', 'a', 'x', 'y']);
  });

  it('keeps the queue when everything drawn is in it', () => {
    // Given a shuffled queue
    const queue = makeShuffled(['b', 'a']);

    // When only its own songs are drawn
    const next = extendQueue(queue, makeQueue(['a']), 50);

    // Then it is the same queue
    expect(next).toBe(queue);
  });
});
