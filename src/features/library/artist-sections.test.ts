import { describe, expect, it } from 'bun:test';

import type { AlbumSummary, ArtistDetail } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';

import { ArtistSection, buildArtistSections } from './artist-sections';

function makeAlbums(count: number): readonly AlbumSummary[] {
  return Array.from({ length: count }, (_, index) => ({ id: `al-${index}`, name: `A${index}` }));
}

function makeTracks(count: number): readonly Track[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t-${index}`,
    uri: `https://example.com/${index}`,
    title: `T${index}`,
    durationMs: 1000,
  }));
}

function makeDetail(albumCount: number, trackCount: number): ArtistDetail {
  return { albums: makeAlbums(albumCount), tracks: makeTracks(trackCount) };
}

describe('buildArtistSections', () => {
  it('previews five albums and five tracks and counts the rest', () => {
    // Given an artist with seven albums and twelve tracks
    const detail = makeDetail(7, 12);

    // When the sections are built with nothing expanded
    const sections = buildArtistSections(detail, new Set());

    // Then each section shows five items and reports how many are hidden
    expect(
      sections.map((section) => [section.key, section.data.length, section.hiddenCount]),
    ).toEqual([
      [ArtistSection.Albums, 5, 2],
      [ArtistSection.Tracks, 5, 7],
    ]);
  });

  it('shows every item of an expanded section', () => {
    // Given an artist with twelve tracks
    const detail = makeDetail(7, 12);

    // When the sections are built with tracks expanded
    const sections = buildArtistSections(detail, new Set([ArtistSection.Tracks]));

    // Then all tracks are shown and none are hidden
    expect(sections[1]?.data).toHaveLength(12);
    expect(sections[1]?.hiddenCount).toBe(0);
  });

  it('leaves out a section with nothing in it', () => {
    // Given an artist with tracks but no albums
    const detail = makeDetail(0, 3);

    // When the sections are built
    const sections = buildArtistSections(detail, new Set());

    // Then only the tracks section remains
    expect(sections.map((section) => section.key)).toEqual([ArtistSection.Tracks]);
  });

  it('turns albums into rows and keeps tracks as tracks', () => {
    // Given an artist with one album and one track
    const detail = makeDetail(1, 1);

    // When the sections are built
    const sections = buildArtistSections(detail, new Set());

    // Then the album becomes a browse row and the track stays playable
    expect(sections[0]?.data[0]).toEqual({
      kind: 'album',
      row: { id: 'al-0', title: 'A0' },
    });
    expect(sections[1]?.data[0]).toMatchObject({ kind: 'track', track: { id: 't-0' } });
  });
});
