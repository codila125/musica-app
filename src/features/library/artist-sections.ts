import type { ArtistDetail } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';

import { type BrowseRow, toAlbumRow } from './browse-rows';

/** How many albums and tracks an artist page shows before "Show all". */
export const ARTIST_PREVIEW_SIZE = 5;

export const ArtistSection = {
  Albums: 'albums',
  Tracks: 'tracks',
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

function buildSection(
  key: ArtistSection,
  title: string,
  items: readonly ArtistListItem[],
  isExpanded: boolean,
): ArtistSectionData {
  const data = isExpanded ? items : items.slice(0, ARTIST_PREVIEW_SIZE);
  return { key, title, data, hiddenCount: items.length - data.length };
}

/** The albums and tracks sections of an artist page, each previewed until expanded. */
export function buildArtistSections(
  detail: ArtistDetail,
  expanded: ReadonlySet<ArtistSection>,
): readonly ArtistSectionData[] {
  const sections = [
    buildSection(
      ArtistSection.Albums,
      'Albums',
      detail.albums.map((album) => ({ kind: 'album', row: toAlbumRow(album) })),
      expanded.has(ArtistSection.Albums),
    ),
    buildSection(
      ArtistSection.Tracks,
      'Tracks',
      detail.tracks.map((track) => ({ kind: 'track', track })),
      expanded.has(ArtistSection.Tracks),
    ),
  ];
  return sections.filter((section) => section.data.length > 0);
}
