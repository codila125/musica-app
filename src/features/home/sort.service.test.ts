import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

import { canSortSongs, sortTracks } from './sort.service';

describe('canSortSongs', () => {
  it('offers sorting only for a server that sorts', () => {
    // Given every kind of source, and none
    const sources = ['jellyfin', 'subsonic', 'local', null] as const;

    // When each is asked whether its songs can be sorted
    const sortable = sources.filter(canSortSongs);

    // Then only Jellyfin can
    expect(sortable).toEqual(['jellyfin']);
  });
});

describe('sortTracks', () => {
  it('orders tracks by length in the selected direction', () => {
    // Given downloaded tracks with different durations
    const tracks: readonly Track[] = [
      { id: 'short', uri: 'file:///short.mp3', title: 'Short', durationMs: 1 },
      { id: 'long', uri: 'file:///long.mp3', title: 'Long', durationMs: 3 },
    ];

    // When they are sorted by descending length
    const sorted = sortTracks(tracks, {
      sort: TrackSort.Length,
      direction: SortDirection.Descending,
    });

    // Then the longest track comes first
    expect(sorted.map((track) => track.id)).toEqual(['long', 'short']);
  });

  it('orders tracks alphabetically in the selected direction', () => {
    // Given downloaded tracks with different titles
    const tracks: readonly Track[] = [
      { id: 'z', uri: 'file:///z.mp3', title: 'Zebra', durationMs: 1 },
      { id: 'a', uri: 'file:///a.mp3', title: 'Apple', durationMs: 1 },
    ];

    // When they are sorted by ascending title
    const sorted = sortTracks(tracks, {
      sort: TrackSort.Alphabetical,
      direction: SortDirection.Ascending,
    });

    // Then the alphabetically first track comes first
    expect(sorted.map((track) => track.id)).toEqual(['a', 'z']);
  });

  it('orders tracks by latest download date', () => {
    // Given downloaded tracks with different download times
    const tracks = [
      {
        id: 'old',
        uri: 'file:///old.mp3',
        title: 'Old',
        durationMs: 1,
        downloadedAt: 100,
      },
      {
        id: 'new',
        uri: 'file:///new.mp3',
        title: 'New',
        durationMs: 1,
        downloadedAt: 200,
      },
    ];

    // When they are sorted by latest download first
    const sorted = sortTracks(tracks, {
      sort: TrackSort.Date,
      direction: SortDirection.Descending,
    });

    // Then the most recently downloaded track comes first
    expect(sorted.map((track) => track.id)).toEqual(['new', 'old']);
  });
});
