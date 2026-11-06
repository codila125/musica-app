import type { ParseResult } from '@/shared/remote-source/parse-result';
import type { AlbumSummary, ArtistSummary } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';

import {
  artworkUrl,
  hasPrimaryImage,
  parseItemsResponse,
  readItemRecords,
} from './jellyfin.service';
import type { JellyfinConnection } from './jellyfin.types';

function toArtist(
  item: Record<string, unknown>,
  connection: JellyfinConnection,
): ArtistSummary | null {
  const id = item.Id;
  const name = item.Name;
  if (typeof id !== 'string' || typeof name !== 'string') return null;
  return {
    id,
    name,
    ...(hasPrimaryImage(item) ? { artworkUrl: artworkUrl(connection, id) } : {}),
  };
}

function toAlbum(
  item: Record<string, unknown>,
  connection: JellyfinConnection,
): AlbumSummary | null {
  const base = toArtist(item, connection);
  if (base === null) return null;
  const artist = typeof item.AlbumArtist === 'string' ? item.AlbumArtist.trim() : '';
  const year = item.ProductionYear;
  return {
    id: base.id,
    name: base.name,
    ...(artist ? { artist } : {}),
    ...(typeof year === 'number' ? { year } : {}),
    ...(base.artworkUrl ? { artworkUrl: base.artworkUrl } : {}),
  };
}

function parseRecords<T>(
  payload: unknown,
  toSummary: (item: Record<string, unknown>) => T | null,
): ParseResult<readonly T[]> {
  const records = readItemRecords(payload);
  if (!records.ok) return records;
  return {
    ok: true,
    value: records.value.map(toSummary).filter((summary): summary is T => summary !== null),
  };
}

export function parseAlbumsResponse(
  payload: unknown,
  connection: JellyfinConnection,
): ParseResult<readonly AlbumSummary[]> {
  return parseRecords(payload, (item) => toAlbum(item, connection));
}

export function parseArtistsResponse(
  payload: unknown,
  connection: JellyfinConnection,
): ParseResult<readonly ArtistSummary[]> {
  return parseRecords(payload, (item) => toArtist(item, connection));
}

export type ArtistTracks = {
  readonly tracks: readonly Track[];
  /** The albums the tracks belong to, each once, in first-seen order. */
  readonly albumIds: readonly string[];
};

/**
 * Reads an artist's tracks along with their albums. Albums are found through the tracks
 * because an album without a matching album artist tag is not linked to the artist.
 */
export function parseArtistTracksResponse(
  payload: unknown,
  connection: JellyfinConnection,
): ParseResult<ArtistTracks> {
  const tracks = parseItemsResponse(payload, connection);
  const records = readItemRecords(payload);
  if (!tracks.ok) return tracks;
  if (!records.ok) return records;
  const albumIds = records.value.flatMap((item) =>
    typeof item.AlbumId === 'string' ? [item.AlbumId] : [],
  );
  return { ok: true, value: { tracks: tracks.value, albumIds: [...new Set(albumIds)] } };
}
