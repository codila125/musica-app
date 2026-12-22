import { describe, expect, it } from 'bun:test';

import type { AlbumSummary, ArtistDetail } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';
import { makeTrack } from '@/shared/types/track.test-support';

import { ArtistSection, buildArtistSections } from './artist-sections';

function makeAlbums(count: number): readonly AlbumSummary[] {
  return Array.from({ length: count }, (_, index) => ({ id: `al-${index}`, name: `A${index}` }));
}

function makeTracks(count: number): readonly Track[] {
  return Array.from({ length: count }, (_, index) => makeTrack({ id: `t-${index}` }));
}

function makeDetail(albumCount: number, trackCount: number): ArtistDetail {
  return { albums: makeAlbums(albumCount), tracks: makeTracks(trackCount) };
}

const COLLAPSED = { artistName: 'Nina Simone', expanded: new Set<ArtistSection>() };

describe('buildArtistSections', () => {
  it('previews five songs then five albums and counts the rest', () => {
    // Given an artist with seven albums and twelve songs
    const detail = makeDetail(7, 12);

    // When the sections are built with nothing expanded
    const sections = buildArtistSections(detail, COLLAPSED);

    // Then each section shows five items and reports how many are hidden
    expect(
      sections.map((section) => [section.title, section.data.length, section.hiddenCount]),
    ).toEqual([
      ['Songs', 5, 7],
      ['Albums', 5, 2],
    ]);
  });

  it('shows every item of an expanded section', () => {
    // Given an artist with twelve songs
    const detail = makeDetail(7, 12);

    // When the sections are built with songs expanded
    const sections = buildArtistSections(detail, {
      ...COLLAPSED,
      expanded: new Set([ArtistSection.Songs]),
    });

    // Then all songs are shown and none are hidden
    expect(sections[0]?.data).toHaveLength(12);
    expect(sections[0]?.hiddenCount).toBe(0);
  });

  it('leaves out a section with nothing in it', () => {
    // Given an artist with songs but no albums
    const detail = makeDetail(0, 3);

    // When the sections are built
    const sections = buildArtistSections(detail, COLLAPSED);

    // Then only the songs section remains
    expect(sections.map((section) => section.key)).toEqual([ArtistSection.Songs]);
  });

  it('sets albums credited to someone else apart', () => {
    // Given one album by the artist and one by another
    const albums = [
      { id: 'own', name: 'Pastel Blues', artist: 'nina simone' },
      { id: 'other', name: 'Jazz Greats', artist: 'Various Artists' },
    ];

    // When the sections are built
    const sections = buildArtistSections({ albums, tracks: [] }, COLLAPSED);

    // Then the other one is listed as an appearance
    expect(sections.map(({ title, data }) => [title, data.length])).toEqual([
      ['Albums', 1],
      ['Appears on', 1],
    ]);
    expect(sections[1]?.data[0]).toMatchObject({ kind: 'album', row: { id: 'other' } });
  });

  it('turns albums into rows and keeps songs as tracks', () => {
    // Given an artist with one album and one song
    const detail = makeDetail(1, 1);

    // When the sections are built
    const sections = buildArtistSections(detail, COLLAPSED);

    // Then the song stays playable and the album becomes a browse row
    expect(sections[0]?.data[0]).toMatchObject({ kind: 'track', track: { id: 't-0' } });
    expect(sections[1]?.data[0]).toEqual({ kind: 'album', row: { id: 'al-0', title: 'A0' } });
  });
});
