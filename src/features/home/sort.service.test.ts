import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';
import {
  getOfflineSortOptions,
  getSortMenuLabel,
  getSortOptions,
  isSameSortSelection,
  SORT_OPTIONS,
  SortDirection,
  sortTracks,
  TrackSort,
} from './sort.service';

describe('getSortOptions', () => {
  it('exposes the server-supported options for Jellyfin', () => {
    // Given a Jellyfin source
    const options = getSortOptions('jellyfin');

    // When the source sort options are requested
    // Then date, length, and alphabetical options are available
    expect(options).toEqual(SORT_OPTIONS);
  });

  it('hides sorting when the source cannot sort on the server', () => {
    // Given local and Subsonic sources without server-side sort support
    const localOptions = getSortOptions('local');
    const subsonicOptions = getSortOptions('subsonic');

    // When their sort options are requested
    // Then no client-side fallback options are offered
    expect(localOptions).toEqual([]);
    expect(subsonicOptions).toEqual([]);
  });

  it('keeps date direction values for the server request', () => {
    // Given the latest-added date option
    const latestOption = SORT_OPTIONS[1];

    // When the option is inspected
    // Then it carries descending direction for the server
    expect(latestOption?.selection.direction).toBe(SortDirection.Descending);
  });
});

describe('offline sorting', () => {
  it('offers length and alphabetical options', () => {
    // Given the offline library

    // When its sort options are requested
    const options = getOfflineSortOptions();

    // Then date, length, and alphabetical fields are offered
    expect(options.map((option) => option.selection)).toEqual([
      { sort: TrackSort.Date, direction: SortDirection.Ascending },
      { sort: TrackSort.Date, direction: SortDirection.Descending },
      { sort: TrackSort.Length, direction: SortDirection.Ascending },
      { sort: TrackSort.Length, direction: SortDirection.Descending },
      { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending },
      { sort: TrackSort.Alphabetical, direction: SortDirection.Descending },
    ]);
  });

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

describe('getSortMenuLabel', () => {
  it('names the current order when tracks can be sorted', () => {
    // Given sort options with newest first selected
    const selection = { sort: TrackSort.Date, direction: SortDirection.Descending };

    // When the menu label is built
    const label = getSortMenuLabel(SORT_OPTIONS, selection);

    // Then it announces the current order
    expect(label).toBe('Sort tracks, currently Newest first');
  });

  it('describes view options when there is nothing to sort', () => {
    // Given no sort options
    const selection = { sort: TrackSort.Date, direction: SortDirection.Descending };

    // When the menu label is built
    const label = getSortMenuLabel([], selection);

    // Then it describes the menu as view options
    expect(label).toBe('View options');
  });
});

describe('isSameSortSelection', () => {
  it('matches only the same sort in the same direction', () => {
    // Given title order ascending
    const selection = { sort: TrackSort.Alphabetical, direction: SortDirection.Ascending };

    // When compared with the same and the reversed order
    const matches = [
      isSameSortSelection(selection, { ...selection }),
      isSameSortSelection(selection, { ...selection, direction: SortDirection.Descending }),
    ];

    // Then only the identical order matches
    expect(matches).toEqual([true, false]);
  });
});
