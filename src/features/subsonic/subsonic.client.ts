import * as Crypto from 'expo-crypto';
import { requestSubsonic } from '@/features/subsonic/subsonic.request';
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
  return requestSubsonic(connection, { method: 'getScanStatus', query: {}, parse: parseScanCount });
}

export async function fetchSongs(
  connection: SubsonicConnection,
  page: TrackPage,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(connection, {
    method: 'search3',
    query: {
      query: page.query?.trim() ?? '',
      songCount: String(page.limit),
      songOffset: String(page.offset),
      artistCount: '0',
      albumCount: '0',
    },
    parse: (payload) => parseSongsResponse(payload, connection),
    signal: page.signal,
  });
}

export function fetchRandomSongs(
  connection: SubsonicConnection,
  count: number,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(connection, {
    method: 'getRandomSongs',
    query: { size: String(count) },
    parse: (payload) => parseRandomSongsResponse(payload, connection),
  });
}

export function fetchPlaylists(
  connection: SubsonicConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly PlaylistSummary[]>> {
  return requestSubsonic(connection, {
    method: 'getPlaylists',
    query: {},
    parse: parsePlaylistsResponse,
    signal,
  });
}

export function fetchPlaylistTracks(
  connection: SubsonicConnection,
  playlistId: string,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(connection, {
    method: 'getPlaylist',
    query: { id: playlistId },
    parse: (payload) => parsePlaylistResponse(payload, connection),
    signal,
  });
}

export function fetchFavoriteTracks(
  connection: SubsonicConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly Track[]>> {
  return requestSubsonic(connection, {
    method: 'getStarred2',
    query: {},
    parse: (payload) => parseStarredTracksResponse(payload, connection),
    signal,
  });
}

export function fetchFavoriteTrackIds(
  connection: SubsonicConnection,
  signal?: AbortSignal,
): Promise<ParseResult<readonly string[]>> {
  return requestSubsonic(connection, {
    method: 'getStarred2',
    query: {},
    parse: parseStarredTrackIdsResponse,
    signal,
  });
}

export function createPlaylist(
  connection: SubsonicConnection,
  name: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(connection, {
    method: 'createPlaylist',
    query: { name },
    parse: parsePingResponse,
  });
}

export function deletePlaylist(
  connection: SubsonicConnection,
  playlistId: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(connection, {
    method: 'deletePlaylist',
    query: { id: playlistId },
    parse: parsePingResponse,
  });
}

export function addTrackToPlaylist(
  connection: SubsonicConnection,
  playlistId: string,
  trackId: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(connection, {
    method: 'updatePlaylist',
    query: { playlistId, songIdToAdd: trackId },
    parse: parsePingResponse,
  });
}

export function removeTrackFromPlaylist(
  connection: SubsonicConnection,
  playlistId: string,
  entryIndex: string,
): Promise<ParseResult<true>> {
  return requestSubsonic(connection, {
    method: 'updatePlaylist',
    query: { playlistId, songIndexToRemove: entryIndex },
    parse: parsePingResponse,
  });
}

export function setTrackFavorite(
  connection: SubsonicConnection,
  trackId: string,
  isFavorite: boolean,
): Promise<ParseResult<true>> {
  return requestSubsonic(connection, {
    method: isFavorite ? 'star' : 'unstar',
    query: { id: trackId },
    parse: parsePingResponse,
  });
}

/** Submits a heard track, which updates its play count and relays it to Last.fm when set up. */
export function scrobbleTrack(
  connection: SubsonicConnection,
  trackId: string,
  playedAtMs: number,
): Promise<ParseResult<true>> {
  return requestSubsonic(connection, {
    method: 'scrobble',
    query: { id: trackId, time: String(playedAtMs), submission: 'true' },
    parse: parsePingResponse,
  });
}
