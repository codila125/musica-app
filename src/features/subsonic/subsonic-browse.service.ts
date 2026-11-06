import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import type { AlbumSummary, ArtistSummary } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';

import { coverArtUrl, parseTrackRecords, readResponse, recordsFrom } from './subsonic.service';
import type { SubsonicConnection } from './subsonic.types';

const UNEXPECTED: ParseResult<never> = {
  ok: false,
  error: RemoteSourceMessage.unexpectedResponse,
};

function toArtist(
  record: Record<string, unknown>,
  connection: SubsonicConnection,
): ArtistSummary | null {
  const { id, name, coverArt } = record;
  if (typeof id !== 'string' || typeof name !== 'string') return null;
  return {
    id,
    name,
    ...(typeof coverArt === 'string' ? { artworkUrl: coverArtUrl(connection, coverArt) } : {}),
  };
}

function toAlbum(
  record: Record<string, unknown>,
  connection: SubsonicConnection,
): AlbumSummary | null {
  const base = toArtist(record, connection);
  if (base === null) return null;
  const artist = typeof record.artist === 'string' ? record.artist.trim() : '';
  return {
    id: base.id,
    name: base.name,
    ...(artist ? { artist } : {}),
    ...(typeof record.year === 'number' ? { year: record.year } : {}),
    ...(base.artworkUrl ? { artworkUrl: base.artworkUrl } : {}),
  };
}

function parseSummaries<T>(
  value: unknown,
  toSummary: (record: Record<string, unknown>) => T | null,
): ParseResult<readonly T[]> {
  const records = recordsFrom(value);
  if (records === null) return UNEXPECTED;
  return {
    ok: true,
    value: records.map(toSummary).filter((summary): summary is T => summary !== null),
  };
}

/** The named object inside an ok response, e.g. `searchResult3` or `album`. */
function readSection(payload: unknown, name: string): Record<string, unknown> | null {
  const section = readResponse(payload)?.[name];
  return typeof section === 'object' && section !== null
    ? (section as Record<string, unknown>)
    : null;
}

export function parseSearchAlbumsResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly AlbumSummary[]> {
  const result = readSection(payload, 'searchResult3');
  if (result === null) return UNEXPECTED;
  return parseSummaries(result.album, (record) => toAlbum(record, connection));
}

export function parseSearchArtistsResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly ArtistSummary[]> {
  const result = readSection(payload, 'searchResult3');
  if (result === null) return UNEXPECTED;
  return parseSummaries(result.artist, (record) => toArtist(record, connection));
}

export function parseArtistResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly AlbumSummary[]> {
  const artist = readSection(payload, 'artist');
  if (artist === null) return UNEXPECTED;
  return parseSummaries(artist.album, (record) => toAlbum(record, connection));
}

export function parseAlbumResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly Track[]> {
  const album = readSection(payload, 'album');
  if (album === null) return UNEXPECTED;
  return parseTrackRecords(album.song, connection);
}
