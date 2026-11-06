import * as Crypto from 'expo-crypto';

import {
  buildAuthParams,
  parsePingResponse,
  parsePlaylistResponse,
  parsePlaylistsResponse,
  parseRandomSongsResponse,
  parseScanCount,
  parseSongsResponse,
  parseStarredTrackIdsResponse,
  parseStarredTracksResponse,
} from '@/features/subsonic/subsonic.service';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import { readJson } from '@/shared/remote-source/read-json';
import type { TrackPage } from '@/shared/remote-source/remote-source.contract';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Subsonic token auth: salt is random, token = md5(password + salt). */
export async function createAuth(password: string): Promise<{ salt: string; token: string }> {
  const salt = toHex(Crypto.getRandomBytes(8));
  const token = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, password + salt);
  return { salt, token };
}

async function requestSubsonic<T>(
  serverUrl: string,
  method: string,
  auth: { readonly username: string; readonly token: string; readonly salt: string },
  query: Readonly<Record<string, string>>,
  parse: (payload: unknown) => ParseResult<T>,
  signal?: AbortSignal,
): Promise<ParseResult<T>> {
  const params = new URLSearchParams(buildAuthParams(auth));
  for (const [key, value] of Object.entries(query)) params.set(key, value);
  try {
    const response = await fetch(`${serverUrl}/rest/${method}.view?${params.toString()}`, {
      signal,
    });
    if (!response.ok) return { ok: false, error: RemoteSourceMessage.invalidSession };
    return parse(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}

function connectionAuth(connection: SubsonicConnection) {
  return {
    username: connection.username,
    token: connection.token,
    salt: connection.salt,
  };
}

export async function ping(
  serverUrl: string,
  auth: { username: string; token: string; salt: string },
): Promise<ParseResult<true>> {
  try {
    const response = await fetch(`${serverUrl}/rest/ping.view?${buildAuthParams(auth)}`);
    if (!response.ok) {
      return { ok: false, error: 'Login failed. Check the server URL and your credentials.' };
    }
    return parsePingResponse(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}

export async function fetchScanCount(connection: SubsonicConnection): Promise<ParseResult<number>> {
  return requestSubsonic(
    connection.serverUrl,
    'getScanStatus',
    connectionAuth(connection),
    {},
    parseScanCount,
  );
}

export async function fetchSongs(
  connection: SubsonicConnection,
  page: TrackPage,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(
    connection.serverUrl,
    'search3',
    connectionAuth(connection),
    {
      query: page.query?.trim() ?? '',
      songCount: String(page.limit),
      songOffset: String(page.offset),
      artistCount: '0',
      albumCount: '0',
    },
    (payload) => parseSongsResponse(payload, connection),
    page.signal,
  );
}

export function fetchRandomSongs(
  connection: SubsonicConnection,
  count: number,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(
    connection.serverUrl,
    'getRandomSongs',
    connectionAuth(connection),
    { size: String(count) },
    (payload) => parseRandomSongsResponse(payload, connection),
  );
}

export function fetchPlaylists(
  connection: SubsonicConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly PlaylistSummary[]>> {
  return requestSubsonic(
    connection.serverUrl,
    'getPlaylists',
    connectionAuth(connection),
    {},
    parsePlaylistsResponse,
    signal,
  );
}

export function fetchPlaylistTracks(
  connection: SubsonicConnection,
  playlistId: string,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(
    connection.serverUrl,
    'getPlaylist',
    connectionAuth(connection),
    { id: playlistId },
    (payload) => parsePlaylistResponse(payload, connection),
    signal,
  );
}

export function fetchFavoriteTracks(
  connection: SubsonicConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(
    connection.serverUrl,
    'getStarred2',
    connectionAuth(connection),
    {},
    (payload) => parseStarredTracksResponse(payload, connection),
    signal,
  );
}

export function fetchFavoriteTrackIds(
  connection: SubsonicConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly string[]>> {
  return requestSubsonic(
    connection.serverUrl,
    'getStarred2',
    connectionAuth(connection),
    {},
    parseStarredTrackIdsResponse,
    signal,
  );
}

export function createPlaylist(
  connection: SubsonicConnection,
  name: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(
    connection.serverUrl,
    'createPlaylist',
    connectionAuth(connection),
    { name },
    parsePingResponse,
  );
}

export function deletePlaylist(
  connection: SubsonicConnection,
  playlistId: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(
    connection.serverUrl,
    'deletePlaylist',
    connectionAuth(connection),
    { id: playlistId },
    parsePingResponse,
  );
}

export function addTrackToPlaylist(
  connection: SubsonicConnection,
  playlistId: string,
  trackId: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(
    connection.serverUrl,
    'updatePlaylist',
    connectionAuth(connection),
    { playlistId, songIdToAdd: trackId },
    parsePingResponse,
  );
}

export function removeTrackFromPlaylist(
  connection: SubsonicConnection,
  playlistId: string,
  entryIndex: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(
    connection.serverUrl,
    'updatePlaylist',
    connectionAuth(connection),
    { playlistId, songIndexToRemove: entryIndex },
    parsePingResponse,
  );
}

export function setTrackFavorite(
  connection: SubsonicConnection,
  trackId: string,
  isFavorite: boolean,
): Promise<ParseResult<true>> {
  return requestSubsonic(
    connection.serverUrl,
    isFavorite ? 'star' : 'unstar',
    connectionAuth(connection),
    { id: trackId },
    parsePingResponse,
  );
}

/** Submits a heard track, which updates its play count and relays it to Last.fm when set up. */
export function scrobbleTrack(
  connection: SubsonicConnection,
  trackId: string,
  playedAtMs: number,
): Promise<ParseResult<true>> {
  return requestSubsonic(
    connection.serverUrl,
    'scrobble',
    connectionAuth(connection),
    { id: trackId, time: String(playedAtMs), submission: 'true' },
    parsePingResponse,
  );
}
