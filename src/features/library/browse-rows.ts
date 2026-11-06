import type { AlbumSummary, ArtistSummary } from '@/shared/types/library-browse';

export type BrowseRow = {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly artworkUrl?: string;
};

export function toAlbumRow(album: AlbumSummary): BrowseRow {
  const subtitle = [album.artist, album.year?.toString()].filter(Boolean).join(' · ');
  return {
    id: album.id,
    title: album.name,
    ...(subtitle ? { subtitle } : {}),
    ...(album.artworkUrl ? { artworkUrl: album.artworkUrl } : {}),
  };
}

export function toArtistRow(artist: ArtistSummary): BrowseRow {
  return {
    id: artist.id,
    title: artist.name,
    ...(artist.artworkUrl ? { artworkUrl: artist.artworkUrl } : {}),
  };
}
