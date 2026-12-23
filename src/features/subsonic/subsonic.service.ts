import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';

import type { SubsonicConnection } from './subsonic.types';

const API_VERSION = '1.16.1';
const CLIENT_NAME = 'Musica';
/** Cover thumb size: 44px row box at 2x for retina. */
const COVER_ART_SIZE = 88;

export function buildAuthParams(auth: { username: string; token: string; salt: string }): string {
  const params = new URLSearchParams({
    u: auth.username,
    t: auth.token,
    s: auth.salt,
    v: API_VERSION,
    c: CLIENT_NAME,
    f: 'json',
  });
  return params.toString();
}

export function readResponse(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const body = (payload as Record<string, unknown>)['subsonic-response'];
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
}

/** Why the server refused; Subsonic answers with HTTP 200 even then. Null when it did not refuse. */
export function refusalIn(payload: unknown): string | null {
  const body = readResponse(payload);
  if (body?.status !== 'failed') return null;
  const error = body.error as Record<string, unknown> | undefined;
  return typeof error?.message === 'string'
    ? error.message
    : RemoteSourceMessage.unexpectedResponse;
}

export function parsePingResponse(payload: unknown): ParseResult<true> {
  const body = readResponse(payload);
  if (body === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  if (body.status === 'ok') {
    return { ok: true, value: true };
  }
  const error = body.error as Record<string, unknown> | undefined;
  const message = typeof error?.message === 'string' ? error.message : 'Login failed.';
  return { ok: false, error: message };
}

export function parseScanCount(payload: unknown): ParseResult<number> {
  const body = readResponse(payload);
  const scanStatus = body?.scanStatus as Record<string, unknown> | undefined;
  const count = scanStatus?.count;
  if (typeof count !== 'number') {
    return { ok: false, error: RemoteSourceMessage.trackCountUnavailable };
  }
  return { ok: true, value: count };
}

function streamUrl(connection: SubsonicConnection, songId: string): string {
  const auth = buildAuthParams({
    username: connection.username,
    token: connection.token,
    salt: connection.salt,
  });
  return `${connection.serverUrl}/rest/stream.view?id=${encodeURIComponent(songId)}&${auth}`;
}

export function coverArtUrl(connection: SubsonicConnection, coverArtId: string): string {
  const auth = buildAuthParams({
    username: connection.username,
    token: connection.token,
    salt: connection.salt,
  });
  return `${connection.serverUrl}/rest/getCoverArt.view?id=${encodeURIComponent(coverArtId)}&size=${COVER_ART_SIZE}&${auth}`;
}

type LyricsSong = { readonly id: string; readonly title: string; readonly artist: string };

/** Asks by song ID; the title and artist let `lib/lyrics` fall back to the older endpoint. */
function lyricsUrl(connection: SubsonicConnection, { id, title, artist }: LyricsSong): string {
  const params = new URLSearchParams(
    buildAuthParams({
      username: connection.username,
      token: connection.token,
      salt: connection.salt,
    }),
  );
  params.set('id', id);
  params.set('title', title);
  if (artist) params.set('artist', artist);
  return `${connection.serverUrl}/rest/getLyricsBySongId.view?${params.toString()}`;
}

/** OpenSubsonic replay gain: the track gain, or the server's fallback when it has none. */
function replayGainDb(song: Record<string, unknown>): number | undefined {
  const replayGain = song.replayGain;
  if (typeof replayGain !== 'object' || replayGain === null) return undefined;
  const { trackGain, fallbackGain } = replayGain as Record<string, unknown>;
  if (typeof trackGain === 'number') return trackGain;
  return typeof fallbackGain === 'number' ? fallbackGain : undefined;
}

function toTrack(
  song: Record<string, unknown>,
  connection: SubsonicConnection,
  playlistIndex?: number,
): Track | null {
  const id = song.id;
  const title = song.title;
  if (typeof id !== 'string' || typeof title !== 'string') {
    return null;
  }
  const duration = song.duration;
  const artist = typeof song.artist === 'string' ? song.artist.trim() : '';
  const coverArt = song.coverArt;
  const suffix = song.suffix;
  const gainDb = replayGainDb(song);
  return {
    id,
    title,
    durationMs: typeof duration === 'number' ? duration * 1000 : 0,
    uri: streamUrl(connection, id),
    lyricsUri: lyricsUrl(connection, { id, title, artist }),
    ...(artist ? { artist } : {}),
    ...(typeof coverArt === 'string' ? { artworkUrl: coverArtUrl(connection, coverArt) } : {}),
    ...(typeof suffix === 'string' && suffix.length > 0 ? { format: suffix.toUpperCase() } : {}),
    ...(gainDb !== undefined ? { gainDb } : {}),
    ...(playlistIndex !== undefined ? { playlistEntryId: String(playlistIndex) } : {}),
  };
}

export function recordsFrom(value: unknown): readonly Record<string, unknown>[] | null {
  if (value === undefined) return [];
  if (Array.isArray(value)) {
    return value.filter(
      (entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null,
    );
  }
  return typeof value === 'object' && value !== null ? [value as Record<string, unknown>] : null;
}

export function parseTrackRecords(
  value: unknown,
  connection: SubsonicConnection,
  withPlaylistIndex = false,
): ParseResult<readonly Track[]> {
  const records = recordsFrom(value);
  if (records === null) return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  return {
    ok: true,
    value: records
      .map((song, index) => toTrack(song, connection, withPlaylistIndex ? index : undefined))
      .filter((track): track is Track => track !== null),
  };
}

export function parseSongsResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly Track[]> {
  const body = readResponse(payload);
  if (body === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const result = body.searchResult3 as Record<string, unknown> | undefined;
  return parseTrackRecords(result?.song, connection);
}

export function parseRandomSongsResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly Track[]> {
  const body = readResponse(payload);
  if (body === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const result = body.randomSongs as Record<string, unknown> | undefined;
  return parseTrackRecords(result?.song, connection);
}

export function parsePlaylistsResponse(payload: unknown): ParseResult<readonly PlaylistSummary[]> {
  const body = readResponse(payload);
  if (body === null) return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  const playlists = body.playlists as Record<string, unknown> | undefined;
  const records = recordsFrom(playlists?.playlist);
  if (records === null) return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  return {
    ok: true,
    value: records.flatMap((record): PlaylistSummary[] => {
      if (typeof record.id !== 'string' || typeof record.name !== 'string') return [];
      return [
        {
          id: record.id,
          name: record.name,
          trackCount: typeof record.songCount === 'number' ? record.songCount : 0,
        },
      ];
    }),
  };
}

export function parsePlaylistResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly Track[]> {
  const body = readResponse(payload);
  if (body === null) return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  const playlist = body.playlist as Record<string, unknown> | undefined;
  if (playlist === undefined) return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  return parseTrackRecords(playlist.entry, connection, true);
}

function parseStarredSongRecords(
  payload: unknown,
): ParseResult<readonly Record<string, unknown>[]> {
  const body = readResponse(payload);
  if (body === null) return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  const starred = body.starred2 as Record<string, unknown> | undefined;
  if (starred === undefined) return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  const records = recordsFrom(starred.song);
  return records === null
    ? { ok: false, error: RemoteSourceMessage.unexpectedResponse }
    : { ok: true, value: records };
}

export function parseStarredTracksResponse(
  payload: unknown,
  connection: SubsonicConnection,
): ParseResult<readonly Track[]> {
  const records = parseStarredSongRecords(payload);
  return records.ok ? parseTrackRecords(records.value, connection) : records;
}

export function parseStarredTrackIdsResponse(payload: unknown): ParseResult<readonly string[]> {
  const records = parseStarredSongRecords(payload);
  if (!records.ok) return records;
  return {
    ok: true,
    value: records.value.flatMap((song): string[] =>
      typeof song.id === 'string' && typeof song.title === 'string' ? [song.id] : [],
    ),
  };
}
