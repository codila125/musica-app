import type { AlbumSummary, ArtistDetail } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';
import { formatSongCount } from '@/shared/utils/format-song-count';

function joinDetails(details: readonly (string | undefined)[]): string {
  return details.filter(Boolean).join(' · ');
}

function sharedArtist(tracks: readonly Track[]): string | undefined {
  const artist = tracks[0]?.artist;
  return tracks.every((track) => track.artist === artist) ? artist : undefined;
}

/** The line under an album's title, with only what is known about it. */
export function albumDetails(tracks: readonly Track[], summary: AlbumSummary | null): string {
  return joinDetails([
    summary?.artist ?? sharedArtist(tracks),
    summary?.year?.toString(),
    tracks.length > 0 ? formatSongCount(tracks.length) : undefined,
  ]);
}

/** The line under an artist's name. */
export function artistDetails({ albums, tracks }: ArtistDetail): string {
  const albumCount = `${albums.length} ${albums.length === 1 ? 'album' : 'albums'}`;
  return joinDetails([
    albums.length > 0 ? albumCount : undefined,
    tracks.length > 0 ? formatSongCount(tracks.length) : undefined,
  ]);
}
