import type { AlbumSummary, ArtistDetail } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';

import { type BrowseRow, toAlbumRow } from './browse-rows';

/** How many items of a section an artist page shows before "Show all". */
export const ARTIST_PREVIEW_SIZE = 5;

export const ArtistSection = {
  Songs: 'songs',
  Albums: 'albums',
  AppearsOn: 'appears-on',
} as const;

export type ArtistSection = (typeof ArtistSection)[keyof typeof ArtistSection];

export type ArtistListItem =
  | { readonly kind: 'album'; readonly row: BrowseRow }
  | { readonly kind: 'track'; readonly track: Track };

export type ArtistSectionData = {
  readonly key: ArtistSection;
  readonly title: string;
  readonly data: readonly ArtistListItem[];
  /** Items left out until the section is expanded. */
  readonly hiddenCount: number;
};

type ArtistSectionsOptions = {
  readonly artistName: string;
  readonly expanded: ReadonlySet<ArtistSection>;
};

function toAlbumItem(album: AlbumSummary): ArtistListItem {
  return { kind: 'album', row: toAlbumRow(album) };
}

function toTrackItem(track: Track): ArtistListItem {
  return { kind: 'track', track };
}

/** Whether the server credits the album to someone else than the artist. */
function isByAnother(album: AlbumSummary, artistName: string): boolean {
  if (album.artist === undefined || artistName === '') return false;
  return album.artist.toLowerCase() !== artistName.toLowerCase();
}

/** An artist's songs, their albums and the others they appear on, each previewed until expanded. */
export function buildArtistSections(
  { albums, tracks }: ArtistDetail,
  { artistName, expanded }: ArtistSectionsOptions,
): readonly ArtistSectionData[] {
  const ownAlbums = albums.filter((album) => !isByAnother(album, artistName));
  const otherAlbums = albums.filter((album) => isByAnother(album, artistName));
  const sections = [
    { key: ArtistSection.Songs, title: 'Songs', items: tracks.map(toTrackItem) },
    { key: ArtistSection.Albums, title: 'Albums', items: ownAlbums.map(toAlbumItem) },
    { key: ArtistSection.AppearsOn, title: 'Appears on', items: otherAlbums.map(toAlbumItem) },
  ];
  return sections
    .filter(({ items }) => items.length > 0)
    .map(({ key, title, items }) => {
      const data = expanded.has(key) ? items : items.slice(0, ARTIST_PREVIEW_SIZE);
      return { key, title, data, hiddenCount: items.length - data.length };
    });
}
