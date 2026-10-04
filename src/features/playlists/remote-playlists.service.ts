import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import {
  addTrackToPlaylist as addJellyfinTrack,
  createPlaylist as createJellyfinPlaylist,
  deletePlaylist as deleteJellyfinPlaylist,
  fetchFavoriteTrackIds as fetchJellyfinFavoriteIds,
  fetchFavoriteTracks as fetchJellyfinFavorites,
  fetchFavoriteTracksPage as fetchJellyfinFavoritesPage,
  fetchPlaylists as fetchJellyfinPlaylists,
  fetchPlaylistTracks as fetchJellyfinPlaylistTracks,
  removeTrackFromPlaylist as removeJellyfinTrack,
  setTrackFavorite as setJellyfinFavorite,
} from '@/features/jellyfin/jellyfin.client';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import type { MusicSource } from '@/features/library/library.types';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import {
  addTrackToPlaylist as addSubsonicTrack,
  createPlaylist as createSubsonicPlaylist,
  deletePlaylist as deleteSubsonicPlaylist,
  fetchFavoriteTrackIds as fetchSubsonicFavoriteIds,
  fetchFavoriteTracks as fetchSubsonicFavorites,
  fetchPlaylists as fetchSubsonicPlaylists,
  fetchPlaylistTracks as fetchSubsonicPlaylistTracks,
  removeTrackFromPlaylist as removeSubsonicTrack,
  setTrackFavorite as setSubsonicFavorite,
} from '@/features/subsonic/subsonic.client';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { loadConnection } from '@/lib/secure-credentials';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import { unwrapParseResult } from '@/shared/remote-source/parse-result';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import { subscribeToSourceAvailability } from '@/shared/source-availability-events';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';

export type PlaylistSource = Exclude<MusicSource, 'local'>;

const COLLECTION_CACHE_TTL_MS = 30_000;
const MAX_CACHED_RESPONSES = 32;
const REMOTE_SOURCES: readonly PlaylistSource[] = ['jellyfin', 'subsonic'];

type CacheEntry = { readonly expiresAt: number; readonly value: unknown };

const collectionCache = new Map<string, CacheEntry>();
const inFlightCollectionReads = new Map<string, Promise<unknown>>();
const sourceGenerations = new Map<PlaylistSource, number>();

type ProviderOperation<T> = {
  readonly jellyfin: (connection: JellyfinConnection) => Promise<ParseResult<T>>;
  readonly subsonic: (connection: SubsonicConnection) => Promise<ParseResult<T>>;
};

function connectionScope(
  source: PlaylistSource,
  connection: JellyfinConnection | SubsonicConnection,
): string {
  const accountId = 'userId' in connection ? connection.userId : connection.username;
  return `${source}:${connection.serverUrl}:${accountId}:`;
}

function saveCachedResponse(key: string, value: unknown): void {
  const now = Date.now();
  for (const [cachedKey, entry] of collectionCache) {
    if (entry.expiresAt <= now) collectionCache.delete(cachedKey);
  }
  if (!collectionCache.has(key) && collectionCache.size >= MAX_CACHED_RESPONSES) {
    const oldestKey = collectionCache.keys().next().value;
    if (oldestKey !== undefined) collectionCache.delete(oldestKey);
  }
  collectionCache.set(key, { expiresAt: now + COLLECTION_CACHE_TTL_MS, value });
}

function cachedRead<T>(
  options: { readonly source: PlaylistSource; readonly key: string; readonly signal?: AbortSignal },
  load: () => Promise<T>,
): Promise<T> {
  const { source, key, signal } = options;
  const cached = collectionCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value as T);
  collectionCache.delete(key);

  if (signal) {
    const generation = sourceGenerations.get(source) ?? 0;
    if (signal.aborted) return Promise.reject(new Error('Collection read cancelled.'));
    return load().then((value) => {
      if (!signal.aborted && (sourceGenerations.get(source) ?? 0) === generation)
        saveCachedResponse(key, value);
      return value;
    });
  }
  const pending = inFlightCollectionReads.get(key);
  if (pending) return pending as Promise<T>;

  const generation = sourceGenerations.get(source) ?? 0;
  const request = load()
    .then((value) => {
      if ((sourceGenerations.get(source) ?? 0) === generation) {
        saveCachedResponse(key, value);
      }
      return value;
    })
    .finally(() => {
      if (inFlightCollectionReads.get(key) === request) inFlightCollectionReads.delete(key);
    });
  inFlightCollectionReads.set(key, request);
  return request;
}

function invalidateCollectionCache(source?: PlaylistSource): void {
  const sources = source === undefined ? REMOTE_SOURCES : [source];
  for (const sourceKey of sources) {
    sourceGenerations.set(sourceKey, (sourceGenerations.get(sourceKey) ?? 0) + 1);
    const prefix = `${sourceKey}:`;
    for (const key of collectionCache.keys()) {
      if (key.startsWith(prefix)) collectionCache.delete(key);
    }
    for (const key of inFlightCollectionReads.keys()) {
      if (key.startsWith(prefix)) inFlightCollectionReads.delete(key);
    }
  }
}

subscribeToSourceAvailability(() => invalidateCollectionCache());

async function withConnection<T>(
  source: PlaylistSource,
  operation: ProviderOperation<T>,
  read?: { readonly resource: string; readonly signal?: AbortSignal },
): Promise<T> {
  const cacheResource = read?.resource;
  const signal = read?.signal;
  if (source === 'jellyfin') {
    return withJellyfinConnection(operation.jellyfin, cacheResource, signal);
  }
  const connection = await loadConnection<SubsonicConnection>(subsonicAdapter.storageKey);
  if (connection === null) throw new Error('Subsonic connection is missing.');
  const load = async (): Promise<T> => unwrapParseResult(await operation.subsonic(connection));
  return cacheResource === undefined
    ? load()
    : cachedRead(
        { source, key: `${connectionScope(source, connection)}${cacheResource}`, signal },
        load,
      );
}

async function withJellyfinConnection<T>(
  operation: (connection: JellyfinConnection) => Promise<ParseResult<T>>,
  cacheResource?: string,
  signal?: AbortSignal,
): Promise<T> {
  const connection = await loadConnection<JellyfinConnection>(jellyfinAdapter.storageKey);
  if (connection === null) throw new Error('Jellyfin connection is missing.');
  const load = async (): Promise<T> => unwrapParseResult(await operation(connection));
  return cacheResource === undefined
    ? load()
    : cachedRead(
        {
          source: 'jellyfin',
          key: `${connectionScope('jellyfin', connection)}${cacheResource}`,
          signal,
        },
        load,
      );
}

async function mutateCollection<T>(
  source: PlaylistSource,
  operation: ProviderOperation<T>,
): Promise<T> {
  const result = await withConnection(source, operation);
  invalidateCollectionCache(source);
  return result;
}

export function fetchPlaylists(
  source: PlaylistSource,
  signal?: AbortSignal,
): Promise<readonly PlaylistSummary[]> {
  return withConnection(
    source,
    {
      jellyfin: (connection) => fetchJellyfinPlaylists(connection, signal),
      subsonic: (connection) => fetchSubsonicPlaylists(connection, signal),
    },
    { resource: 'playlists', signal },
  );
}

export function fetchFavoriteTracks(
  source: PlaylistSource,
  signal?: AbortSignal,
): Promise<readonly Track[]> {
  return withConnection(
    source,
    {
      jellyfin: (connection) => fetchJellyfinFavorites(connection, signal),
      subsonic: (connection) => fetchSubsonicFavorites(connection, signal),
    },
    { resource: 'favorite-tracks', signal },
  );
}

export function fetchFavoriteTrackIds(
  source: PlaylistSource,
  signal?: AbortSignal,
): Promise<readonly string[]> {
  return withConnection(
    source,
    {
      jellyfin: (connection) => fetchJellyfinFavoriteIds(connection, signal),
      subsonic: (connection) => fetchSubsonicFavoriteIds(connection, signal),
    },
    { resource: 'favorite-ids', signal },
  );
}

export function fetchFavoriteTracksPage(page: TrackPage): Promise<readonly Track[]> {
  const query = page.query?.trim() ?? '';
  const sort = page.sort ? `${page.sort.sort}-${page.sort.direction}` : 'default';
  return withJellyfinConnection(
    (connection) => fetchJellyfinFavoritesPage(connection, page),
    `favorite-page:${page.offset}:${page.limit}:${sort}:${encodeURIComponent(query)}`,
    page.signal,
  );
}

export function fetchPlaylistTracks(
  source: PlaylistSource,
  playlistId: string,
  page?: TrackPage,
): Promise<readonly Track[]> {
  return withConnection(
    source,
    {
      jellyfin: (connection) => fetchJellyfinPlaylistTracks(connection, playlistId, page),
      subsonic: (connection) => fetchSubsonicPlaylistTracks(connection, playlistId, page?.signal),
    },
    {
      resource: `playlist-tracks:${playlistId}:${page?.offset ?? 'all'}:${page?.limit ?? 'all'}`,
      signal: page?.signal,
    },
  );
}

export function createPlaylist(source: PlaylistSource, name: string): Promise<true> {
  return mutateCollection(source, {
    jellyfin: (connection) => createJellyfinPlaylist(connection, name),
    subsonic: (connection) => createSubsonicPlaylist(connection, name),
  });
}

export function deletePlaylist(source: PlaylistSource, playlistId: string): Promise<true> {
  return mutateCollection(source, {
    jellyfin: (connection) => deleteJellyfinPlaylist(connection, playlistId),
    subsonic: (connection) => deleteSubsonicPlaylist(connection, playlistId),
  });
}

export function addTrackToPlaylist(
  source: PlaylistSource,
  playlistId: string,
  trackId: string,
): Promise<true> {
  return mutateCollection(source, {
    jellyfin: (connection) => addJellyfinTrack(connection, playlistId, trackId),
    subsonic: (connection) => addSubsonicTrack(connection, playlistId, trackId),
  });
}

export function removeTrackFromPlaylist(
  source: PlaylistSource,
  playlistId: string,
  entryId: string,
): Promise<true> {
  return mutateCollection(source, {
    jellyfin: (connection) => removeJellyfinTrack(connection, playlistId, entryId),
    subsonic: (connection) => removeSubsonicTrack(connection, playlistId, entryId),
  });
}

export function setTrackFavorite(
  source: PlaylistSource,
  trackId: string,
  isFavorite: boolean,
): Promise<true> {
  return mutateCollection(source, {
    jellyfin: (connection) => setJellyfinFavorite(connection, trackId, isFavorite),
    subsonic: (connection) => setSubsonicFavorite(connection, trackId, isFavorite),
  });
}
