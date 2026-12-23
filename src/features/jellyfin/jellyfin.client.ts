import { requestJellyfin } from '@/features/jellyfin/jellyfin.request';
import {
  buildAuthHeader,
  parseAuthResponse,
  parseCountResponse,
  parseItemIdsResponse,
  parseItemsResponse,
  parsePlaylistsResponse,
} from '@/features/jellyfin/jellyfin.service';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { failedResponseMessage, RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import { readJson } from '@/shared/remote-source/read-json';
import {
  type RemoteCredentials,
  TRACK_PAGE_SIZE,
  type TrackPage,
} from '@/shared/remote-source/remote-source.contract';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';
import { SortDirection, TrackSort } from '@/shared/types/track-sort';

const JELLYFIN_SORT_BY: Readonly<Record<TrackSort, string>> = {
  [TrackSort.Date]: 'DateCreated',
  [TrackSort.Length]: 'Runtime',
  [TrackSort.Alphabetical]: 'SortName',
};

const JELLYFIN_SORT_ORDER: Readonly<Record<SortDirection, string>> = {
  [SortDirection.Ascending]: 'Ascending',
  [SortDirection.Descending]: 'Descending',
};

const DEFAULT_SORT: SortSelection = {
  sort: TrackSort.Alphabetical,
  direction: SortDirection.Ascending,
};
const COLLECTION_PAGE_SIZE = TRACK_PAGE_SIZE;

function favoriteItemsQuery(connection: JellyfinConnection) {
  return {
    includeItemTypes: 'Audio',
    isFavorite: 'true',
    recursive: 'true',
    userId: connection.userId,
  };
}

type PagedRequest<T> = {
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly parse: (payload: unknown) => ParseResult<readonly T[]>;
  readonly page?: TrackPage;
  readonly signal?: AbortSignal;
};

async function fetchAllPages<T>(
  connection: JellyfinConnection,
  { path, query, parse, page, signal }: PagedRequest<T>,
): Promise<ParseResult<readonly T[]>> {
  const items: T[] = [];
  try {
    for (let startIndex = page?.offset ?? 0; ; startIndex += COLLECTION_PAGE_SIZE) {
      const params = new URLSearchParams({
        ...query,
        startIndex: String(startIndex),
        limit: String(page?.limit ?? COLLECTION_PAGE_SIZE),
      });
      const response = await fetch(`${connection.serverUrl}${path}?${params.toString()}`, {
        signal: signal ?? page?.signal,
        headers: {
          Authorization: buildAuthHeader({
            deviceId: connection.deviceId,
            token: connection.token,
          }),
        },
      });
      if (!response.ok) return { ok: false, error: failedResponseMessage(response) };
      const result = parse(await readJson(response));
      if (!result.ok) return result;
      items.push(...result.value);
      if (page !== undefined || result.value.length < COLLECTION_PAGE_SIZE)
        return { ok: true, value: items };
    }
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}

type CollectionMutation = {
  readonly path: string;
  readonly method: 'POST' | 'DELETE';
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: Readonly<Record<string, string | readonly string[]>>;
};

async function mutateCollection(
  connection: JellyfinConnection,
  { path, method, query, body }: CollectionMutation,
): Promise<ParseResult<true>> {
  try {
    const queryString = query ? `?${new URLSearchParams(query).toString()}` : '';
    const response = await fetch(`${connection.serverUrl}${path}${queryString}`, {
      method,
      headers: {
        Authorization: buildAuthHeader({ deviceId: connection.deviceId, token: connection.token }),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return response.ok
      ? { ok: true, value: true }
      : { ok: false, error: failedResponseMessage(response) };
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}

export async function authenticate(
  credentials: RemoteCredentials,
  deviceId: string,
): Promise<ParseResult<{ token: string; userId: string }>> {
  try {
    const response = await fetch(`${credentials.serverUrl}/Users/AuthenticateByName`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: buildAuthHeader({ deviceId }),
      },
      body: JSON.stringify({ Username: credentials.username, Pw: credentials.password }),
    });
    if (!response.ok) {
      // 401 is the only status that means bad credentials; anything else
      // (404 wrong path, 400 rejected header, 5xx) must not masquerade as it.
      return {
        ok: false,
        error:
          response.status === 401
            ? RemoteSourceMessage.invalidCredentials
            : `Server returned ${response.status}. Check the server URL.`,
      };
    }
    return parseAuthResponse(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}

export async function fetchAudioCount(
  connection: JellyfinConnection,
): Promise<ParseResult<number>> {
  const query = `userId=${encodeURIComponent(connection.userId)}&IncludeItemTypes=Audio&Recursive=true&Limit=0`;
  try {
    const response = await fetch(`${connection.serverUrl}/Items?${query}`, {
      headers: {
        Authorization: buildAuthHeader({ deviceId: connection.deviceId, token: connection.token }),
      },
    });
    if (!response.ok) {
      return { ok: false, error: failedResponseMessage(response) };
    }
    return parseCountResponse(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}

export async function fetchItems(
  connection: JellyfinConnection,
  page: TrackPage,
): Promise<ParseResult<readonly Track[]>> {
  return fetchTrackPage(connection, page, false);
}

export function fetchFavoriteTracksPage(
  connection: JellyfinConnection,
  page: TrackPage,
): Promise<ParseResult<readonly Track[]>> {
  return fetchTrackPage(connection, page, true);
}

async function fetchTrackPage(
  connection: JellyfinConnection,
  page: TrackPage,
  favoritesOnly: boolean,
): Promise<ParseResult<readonly Track[]>> {
  const sort = page.sort ?? DEFAULT_SORT;
  const searchTerm = page.query?.trim();
  const params = new URLSearchParams({
    userId: connection.userId,
    IncludeItemTypes: 'Audio',
    Recursive: 'true',
    SortBy: JELLYFIN_SORT_BY[sort.sort],
    SortOrder: JELLYFIN_SORT_ORDER[sort.direction],
    StartIndex: String(page.offset),
    Limit: String(page.limit),
    ...(favoritesOnly ? { IsFavorite: 'true' } : {}),
    ...(searchTerm ? { SearchTerm: searchTerm } : {}),
  });
  return requestItems(connection, params, page.signal);
}

export function fetchRandomItems(
  connection: JellyfinConnection,
  count: number,
): Promise<ParseResult<readonly Track[]>> {
  const params = new URLSearchParams({
    userId: connection.userId,
    IncludeItemTypes: 'Audio',
    Recursive: 'true',
    SortBy: 'Random',
    Limit: String(count),
  });
  return requestItems(connection, params);
}

function requestItems(
  connection: JellyfinConnection,
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return requestJellyfin(connection, {
    path: '/Items',
    params,
    parse: (payload) => parseItemsResponse(payload, connection),
    signal,
  });
}

export function fetchPlaylists(
  connection: JellyfinConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly PlaylistSummary[]>> {
  return fetchAllPages(connection, {
    path: '/Items',
    query: { includeItemTypes: 'Playlist', recursive: 'true', userId: connection.userId },
    parse: parsePlaylistsResponse,
    signal,
  });
}

export function fetchFavoriteTracks(
  connection: JellyfinConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return fetchAllPages(connection, {
    path: '/Items',
    query: favoriteItemsQuery(connection),
    parse: (payload) => parseItemsResponse(payload, connection),
    signal,
  });
}

export function fetchFavoriteTrackIds(
  connection: JellyfinConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly string[]>> {
  return fetchAllPages(connection, {
    path: '/Items',
    query: favoriteItemsQuery(connection),
    parse: parseItemIdsResponse,
    signal,
  });
}

export function fetchPlaylistTracks(
  connection: JellyfinConnection,
  playlistId: string,
  page?: TrackPage,
): Promise<ParseResult<readonly Track[]>> {
  return fetchAllPages(connection, {
    path: `/Playlists/${encodeURIComponent(playlistId)}/Items`,
    query: { userId: connection.userId },
    parse: (payload) => parseItemsResponse(payload, connection),
    page,
  });
}

export function createPlaylist(
  connection: JellyfinConnection,
  name: string,
): Promise<ParseResult<true>> {
  return mutateCollection(connection, {
    path: '/Playlists',
    method: 'POST',
    body: { Name: name, UserId: connection.userId, MediaType: 'Audio' },
  });
}

export function deletePlaylist(
  connection: JellyfinConnection,
  playlistId: string,
): Promise<ParseResult<true>> {
  return mutateCollection(connection, {
    path: `/Items/${encodeURIComponent(playlistId)}`,
    method: 'DELETE',
  });
}

export function addTrackToPlaylist(
  connection: JellyfinConnection,
  playlistId: string,
  trackId: string,
): Promise<ParseResult<true>> {
  return mutateCollection(connection, {
    path: `/Playlists/${encodeURIComponent(playlistId)}/Items`,
    method: 'POST',
    query: { ids: trackId, userId: connection.userId },
  });
}

export function removeTrackFromPlaylist(
  connection: JellyfinConnection,
  playlistId: string,
  entryId: string,
): Promise<ParseResult<true>> {
  return mutateCollection(connection, {
    path: `/Playlists/${encodeURIComponent(playlistId)}/Items`,
    method: 'DELETE',
    query: { entryIds: entryId },
  });
}

export function setTrackFavorite(
  connection: JellyfinConnection,
  trackId: string,
  isFavorite: boolean,
): Promise<ParseResult<true>> {
  return mutateCollection(connection, {
    path: `/UserFavoriteItems/${encodeURIComponent(trackId)}`,
    method: isFavorite ? 'POST' : 'DELETE',
    query: { userId: connection.userId },
  });
}

/** Marks a heard track played, which updates its play count and last-played date. */
export function markTrackPlayed(
  connection: JellyfinConnection,
  trackId: string,
  playedAtMs: number,
): Promise<ParseResult<true>> {
  return mutateCollection(connection, {
    path: `/UserPlayedItems/${encodeURIComponent(trackId)}`,
    method: 'POST',
    query: { userId: connection.userId, datePlayed: new Date(playedAtMs).toISOString() },
  });
}
