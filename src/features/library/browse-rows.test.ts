import { describe, expect, it } from 'bun:test';

import { toAlbumRow, toArtistRow } from './browse-rows';

describe('toAlbumRow', () => {
  it('shows the artist and year under the album name', () => {
    // Given an album with an artist, a year and a cover
    const album = {
      id: 'album-1',
      name: 'Blue',
      artist: 'Joni Mitchell',
      year: 1971,
      artworkUrl: 'https://cover',
    };

    // When it becomes a list row
    const row = toAlbumRow(album);

    // Then the subtitle joins the artist and year
    expect(row).toEqual({
      id: 'album-1',
      title: 'Blue',
      subtitle: 'Joni Mitchell · 1971',
      artworkUrl: 'https://cover',
    });
  });

  it('has no subtitle when the album has no artist or year', () => {
    // Given an album with only a name

    // When it becomes a list row
    const row = toAlbumRow({ id: 'album-2', name: 'Untitled' });

    // Then there is no subtitle
    expect(row).toEqual({ id: 'album-2', title: 'Untitled' });
  });
});

describe('toArtistRow', () => {
  it('titles the row with the artist name', () => {
    // Given an artist with a picture

    // When it becomes a list row
    const row = toArtistRow({ id: 'artist-1', name: 'Nina Simone', artworkUrl: 'https://pic' });

    // Then the row carries the name and picture
    expect(row).toEqual({ id: 'artist-1', title: 'Nina Simone', artworkUrl: 'https://pic' });
  });
});
