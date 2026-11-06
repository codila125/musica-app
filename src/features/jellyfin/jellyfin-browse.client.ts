import type { ParseResult } from '@/shared/remote-source/parse-result';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { AlbumSummary, ArtistDetail, ArtistSummary } from '@/shared/types/library-browse';
import type { Track } from '@/shared/types/track';
import { requestJellyfin } from './jellyfin.request';
import { parseItemsResponse } from './jellyfin.service';
import type { JellyfinConnection } from './jellyfin.types';
import {
  parseAlbumsResponse,
  parseArtistsResponse,
  parseArtistTracksResponse,
} from './jellyfin-browse.service';

function pageParams(page: TrackPage): Readonly<Record<string, string>> {
  const searchTerm = page.query?.trim();
  return {
    SortBy: 'SortName',
    SortOrder: 'Ascending',
    StartIndex: String(page.offset),
    Limit: String(page.limit),
    ...(searchTerm ? { SearchTerm: searchTerm } : {}),
  };
}

export function fetchAlbums(
  connection: JellyfinConnection,
  page: TrackPage,
): Promise<ParseResult<readonly AlbumSummary[]>> {
  return requestJellyfin(connection, {
    path: '/Items',
    params: new URLSearchParams({
      userId: connection.userId,
      IncludeItemTypes: 'MusicAlbum',
      Recursive: 'true',
      ...pageParams(page),
    }),
    parse: (payload) => parseAlbumsResponse(payload, connection),
    signal: page.signal,
  });
}

export function fetchArtists(
  connection: JellyfinConnection,
  page: TrackPage,
): Promise<ParseResult<readonly ArtistSummary[]>> {
  return requestJellyfin(connection, {
    path: '/Artists/AlbumArtists',
    params: new URLSearchParams({ userId: connection.userId, ...pageParams(page) }),
    parse: (payload) => parseArtistsResponse(payload, connection),
    signal: page.signal,
  });
}

/** The artist's tracks by name, and the albums those tracks come from, oldest first. */
export async function fetchArtistDetail(
  connection: JellyfinConnection,
  artistId: string,
  signal?: AbortSignal,
): Promise<ParseResult<ArtistDetail>> {
  const artistTracks = await requestJellyfin(connection, {
    path: '/Items',
    params: new URLSearchParams({
      userId: connection.userId,
      IncludeItemTypes: 'Audio',
      Recursive: 'true',
      ArtistIds: artistId,
      SortBy: 'SortName',
    }),
    parse: (payload) => parseArtistTracksResponse(payload, connection),
    signal,
  });
  if (!artistTracks.ok) return artistTracks;
  const { tracks, albumIds } = artistTracks.value;
  if (albumIds.length === 0) return { ok: true, value: { albums: [], tracks } };
  const albums = await requestJellyfin(connection, {
    path: '/Items',
    params: new URLSearchParams({
      userId: connection.userId,
      Ids: albumIds.join(','),
      SortBy: 'ProductionYear,SortName',
    }),
    parse: (payload) => parseAlbumsResponse(payload, connection),
    signal,
  });
  return albums.ok ? { ok: true, value: { albums: albums.value, tracks } } : albums;
}

export function fetchAlbumTracks(
  connection: JellyfinConnection,
  albumId: string,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return requestJellyfin(connection, {
    path: '/Items',
    params: new URLSearchParams({
      userId: connection.userId,
      ParentId: albumId,
      IncludeItemTypes: 'Audio',
      Recursive: 'true',
      SortBy: 'ParentIndexNumber,IndexNumber,SortName',
    }),
    parse: (payload) => parseItemsResponse(payload, connection),
    signal,
  });
}
