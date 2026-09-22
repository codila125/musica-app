import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';

import { filterTracksByQuery } from './filter-tracks-by-query';

function makeTrack(title: string): Track {
  return {
    id: title,
    uri: `file:///music/${title}.mp3`,
    title,
    durationMs: 1_000,
  };
}

describe('filterTracksByQuery', () => {
  it('returns every track for a blank query', () => {
    // Given a track list and a query containing only whitespace
    const tracks = [makeTrack('First Song'), makeTrack('Second Song')];

    // When the tracks are filtered
    const result = filterTracksByQuery(tracks, '  ');

    // Then the original track list remains visible
    expect(result).toEqual(tracks);
  });

  it('matches track titles case-insensitively after trimming the query', () => {
    // Given tracks with different titles
    const tracks = [makeTrack('First Song'), makeTrack('Second Song')];

    // When a mixed-case query contains surrounding whitespace
    const result = filterTracksByQuery(tracks, '  FIRST  ');

    // Then the matching title is returned
    expect(result.map((track) => track.title)).toEqual(['First Song']);
  });

  it('returns no tracks when no title matches', () => {
    // Given tracks without the requested title
    const tracks = [makeTrack('First Song'), makeTrack('Second Song')];

    // When a query does not match any title
    const result = filterTracksByQuery(tracks, 'missing');

    // Then the result is empty
    expect(result).toEqual([]);
  });
});
