import type { Track } from '@/shared/types/track';

export type AlbumSummary = {
  readonly id: string;
  readonly name: string;
  readonly artist?: string;
  readonly year?: number;
  readonly artworkUrl?: string;
};

export type ArtistSummary = {
  readonly id: string;
  readonly name: string;
  readonly artworkUrl?: string;
};

/** What an artist page lists: the albums they appear on and all of their tracks. */
export type ArtistDetail = {
  readonly albums: readonly AlbumSummary[];
  readonly tracks: readonly Track[];
};
