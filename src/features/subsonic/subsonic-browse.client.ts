import type { ParseResult } from '@/shared/remote-source/parse-result';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { AlbumSummary, ArtistDetail, ArtistSummary } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';
import { requestSubsonic } from './subsonic.request';
import type { SubsonicConnection } from './subsonic.types';
import {
  parseAlbumResponse,
  parseArtistResponse,
  parseSearchAlbumsResponse,
  parseSearchArtistsResponse,
} from './subsonic-browse.service';

type SearchKind = 'album' | 'artist';

/** search3 with an empty query lists everything, so one call pages both browse and search. */
function searchQuery(kind: SearchKind, page: TrackPage): Readonly<Record<string, string>> {
  return {
    query: page.query?.trim() ?? '',
    songCount: '0',
    albumCount: kind === 'album' ? String(page.limit) : '0',
    artistCount: kind === 'artist' ? String(page.limit) : '0',
    [`${kind}Offset`]: String(page.offset),
  };
}

export function fetchAlbums(
  connection: SubsonicConnection,
  page: TrackPage,
): Promise<ParseResult<readonly AlbumSummary[]>> {
  return requestSubsonic(connection, {
    method: 'search3',
    query: searchQuery('album', page),
    parse: (payload) => parseSearchAlbumsResponse(payload, connection),
    signal: page.signal,
  });
}

export function fetchArtists(
  connection: SubsonicConnection,
  page: TrackPage,
): Promise<ParseResult<readonly ArtistSummary[]>> {
  return requestSubsonic(connection, {
    method: 'search3',
    query: searchQuery('artist', page),
    parse: (payload) => parseSearchArtistsResponse(payload, connection),
    signal: page.signal,
  });
}

function fetchArtistAlbums(
  connection: SubsonicConnection,
  artistId: string,
  signal?: AbortSignal,
): Promise<ParseResult<readonly AlbumSummary[]>> {
  return requestSubsonic(connection, {
    method: 'getArtist',
    query: { id: artistId },
    parse: (payload) => parseArtistResponse(payload, connection),
    signal,
  });
}

/** The artist's albums, and the songs of every one of them sorted by title. */
export async function fetchArtistDetail(
  connection: SubsonicConnection,
  artistId: string,
  signal?: AbortSignal,
): Promise<ParseResult<ArtistDetail>> {
  const albums = await fetchArtistAlbums(connection, artistId, signal);
  if (!albums.ok) return albums;
  const albumTracks = await Promise.all(
    albums.value.map((album) => fetchAlbumTracks(connection, album.id, signal)),
  );
  const tracks: Track[] = [];
  for (const result of albumTracks) {
    if (!result.ok) return result;
    tracks.push(...result.value);
  }
  tracks.sort((first, second) => first.title.localeCompare(second.title));
  return { ok: true, value: { albums: albums.value, tracks } };
}

export function fetchAlbumTracks(
  connection: SubsonicConnection,
  albumId: string,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(connection, {
    method: 'getAlbum',
    query: { id: albumId },
    parse: (payload) => parseAlbumResponse(payload, connection),
    signal,
  });
}
