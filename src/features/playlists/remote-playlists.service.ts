import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import {
  addTrackToPlaylist as addJellyfinTrack,
  createPlaylist as createJellyfinPlaylist,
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
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';

export type PlaylistSource = Exclude<MusicSource, 'local'>;

type ProviderOperation<T> = {
  readonly jellyfin: (connection: JellyfinConnection) => Promise<ParseResult<T>>;
  readonly subsonic: (connection: SubsonicConnection) => Promise<ParseResult<T>>;
};

async function withConnection<T>(
  source: PlaylistSource,
  operation: ProviderOperation<T>,
): Promise<T> {
  if (source === 'jellyfin') {
    return withJellyfinConnection(operation.jellyfin);
  }
  const connection = await loadConnection<SubsonicConnection>(subsonicAdapter.storageKey);
  if (connection === null) throw new Error('Subsonic connection is missing.');
  return unwrapParseResult(await operation.subsonic(connection));
}

async function withJellyfinConnection<T>(
  operation: (connection: JellyfinConnection) => Promise<ParseResult<T>>,
): Promise<T> {
  const connection = await loadConnection<JellyfinConnection>(jellyfinAdapter.storageKey);
  if (connection === null) throw new Error('Jellyfin connection is missing.');
  return unwrapParseResult(await operation(connection));
}

export function fetchPlaylists(source: PlaylistSource): Promise<readonly PlaylistSummary[]> {
  return withConnection(source, {
    jellyfin: fetchJellyfinPlaylists,
    subsonic: fetchSubsonicPlaylists,
  });
}

export function fetchFavoriteTracks(source: PlaylistSource): Promise<readonly Track[]> {
  return withConnection(source, {
    jellyfin: fetchJellyfinFavorites,
    subsonic: fetchSubsonicFavorites,
  });
}

export function fetchFavoriteTrackIds(source: PlaylistSource): Promise<readonly string[]> {
  return withConnection(source, {
    jellyfin: fetchJellyfinFavoriteIds,
    subsonic: fetchSubsonicFavoriteIds,
  });
}

export function fetchFavoriteTracksPage(page: TrackPage): Promise<readonly Track[]> {
  return withJellyfinConnection((connection) => fetchJellyfinFavoritesPage(connection, page));
}

export function fetchPlaylistTracks(
  source: PlaylistSource,
  playlistId: string,
): Promise<readonly Track[]> {
  return withConnection(source, {
    jellyfin: (connection) => fetchJellyfinPlaylistTracks(connection, playlistId),
    subsonic: (connection) => fetchSubsonicPlaylistTracks(connection, playlistId),
  });
}

export function createPlaylist(source: PlaylistSource, name: string): Promise<true> {
  return withConnection(source, {
    jellyfin: (connection) => createJellyfinPlaylist(connection, name),
    subsonic: (connection) => createSubsonicPlaylist(connection, name),
  });
}

export function addTrackToPlaylist(
  source: PlaylistSource,
  playlistId: string,
  trackId: string,
): Promise<true> {
  return withConnection(source, {
    jellyfin: (connection) => addJellyfinTrack(connection, playlistId, trackId),
    subsonic: (connection) => addSubsonicTrack(connection, playlistId, trackId),
  });
}

export function removeTrackFromPlaylist(
  source: PlaylistSource,
  playlistId: string,
  entryId: string,
): Promise<true> {
  return withConnection(source, {
    jellyfin: (connection) => removeJellyfinTrack(connection, playlistId, entryId),
    subsonic: (connection) => removeSubsonicTrack(connection, playlistId, entryId),
  });
}

export function setTrackFavorite(
  source: PlaylistSource,
  trackId: string,
  isFavorite: boolean,
): Promise<true> {
  return withConnection(source, {
    jellyfin: (connection) => setJellyfinFavorite(connection, trackId, isFavorite),
    subsonic: (connection) => setSubsonicFavorite(connection, trackId, isFavorite),
  });
}
