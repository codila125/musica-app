import { describe, expect, it } from 'bun:test';

import { makeQueue } from '@/features/player/test-helpers';

import { upcomingTracksAfter } from './upcoming-tracks';

describe('upcomingTracksAfter', () => {
  it('starts after the current song', () => {
    // Given a queue of three

    // When the second is playing
    const upcoming = upcomingTracksAfter('b', makeQueue(['a', 'b', 'c']));

    // Then only the third is coming up
    expect(upcoming.map(({ id }) => id)).toEqual(['c']);
  });

  it('is empty when the song is not in the queue', () => {
    // Given a queue without the current song

    // When the upcoming songs are read
    const upcoming = upcomingTracksAfter('other', makeQueue(['a', 'b']));

    // Then nothing is coming up
    expect(upcoming).toEqual([]);
  });
});
