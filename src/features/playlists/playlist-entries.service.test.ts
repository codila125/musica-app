import { describe, expect, it } from 'bun:test';

import { makeTrack } from '@/shared/types/track.test-support';

import { entryAfterRemovals, withoutPlaylistEntry } from './playlist-entries.service';

describe('entryAfterRemovals', () => {
  it('moves up for every entry removed before it', () => {
    // Given the fourth entry of a playlist

    // When the first one is removed, and then the one that is first now
    const entryId = entryAfterRemovals('3', ['0', '0']);

    // Then it is the second entry
    expect(entryId).toBe('1');
  });

  it('is gone once it was removed itself', () => {
    // Given the second entry of a playlist

    // When the first is removed, and then the one that is first now
    const entryId = entryAfterRemovals('1', ['0', '0']);

    // Then there is nothing left to remove
    expect(entryId).toBeNull();
  });
});

describe('withoutPlaylistEntry', () => {
  it('gives the songs behind the removed one their new place', () => {
    // Given a playlist of three songs
    const tracks = ['a', 'b', 'c'].map((id, index) =>
      makeTrack({ id, playlistEntryId: String(index) }),
    );

    // When the first one leaves
    const left = withoutPlaylistEntry(tracks, '0');

    // Then removing b next names the first entry, as the server counts it
    expect(left.map((track) => [track.id, track.playlistEntryId])).toEqual([
      ['b', '0'],
      ['c', '1'],
    ]);
  });
});
