import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import type { PlaylistSummary } from '@/shared/types/playlist';
import type { Track } from '@/shared/types/track';

import type { JellyfinConnection } from './jellyfin.types';

/** Jellyfin RunTimeTicks are 100-nanosecond units. */
const TICKS_PER_MS = 10_000;
/** Cover thumb size: 44px row box at 2x for retina. */
const COVER_ART_SIZE = 88;

function streamUrl(connection: JellyfinConnection, itemId: string): string {
  const query = new URLSearchParams({
    static: 'true',
    ApiKey: connection.token,
    deviceId: connection.deviceId,
  });
  return `${connection.serverUrl}/Audio/${itemId}/stream?${query.toString()}`;
}

function artworkUrl(connection: JellyfinConnection, itemId: string): string {
  return `${connection.serverUrl}/Items/${itemId}/Images/Primary?fillHeight=${COVER_ART_SIZE}&fillWidth=${COVER_ART_SIZE}&ApiKey=${connection.token}`;
}

function lyricsUrl(connection: JellyfinConnection, itemId: string): string {
  const query = new URLSearchParams({
    ApiKey: connection.token,
    deviceId: connection.deviceId,
  });
  return `${connection.serverUrl}/Audio/${itemId}/Lyrics?${query.toString()}`;
}

function hasPrimaryImage(item: Record<string, unknown>): boolean {
  const tags = item.ImageTags;
  return typeof tags === 'object' && tags !== null && 'Primary' in tags;
}

function artistNames(item: Record<string, unknown>): string | undefined {
  if (!Array.isArray(item.Artists)) return undefined;
  const names = item.Artists.map((artist: unknown) =>
    typeof artist === 'string' ? artist.trim() : '',
  ).filter((artist) => artist.length > 0);
  return names.length > 0 ? names.join(', ') : undefined;
}

function toTrack(item: Record<string, unknown>, connection: JellyfinConnection): Track | null {
  const id = item.Id;
  const name = item.Name;
  if (typeof id !== 'string' || typeof name !== 'string') {
    return null;
  }
  const ticks = item.RunTimeTicks;
  const container = item.Container;
  const artist = artistNames(item);
  return {
    id,
    title: name,
    durationMs: typeof ticks === 'number' ? Math.round(ticks / TICKS_PER_MS) : 0,
    uri: streamUrl(connection, id),
    // Servers that predate HasLyrics omit it, so only an explicit false skips the request.
    ...(item.HasLyrics === false ? {} : { lyricsUri: lyricsUrl(connection, id) }),
    ...(artist ? { artist } : {}),
    ...(hasPrimaryImage(item) ? { artworkUrl: artworkUrl(connection, id) } : {}),
    ...(typeof container === 'string' && container.length > 0
      ? { format: container.split(',')[0].toUpperCase() }
      : {}),
    ...(typeof item.NormalizationGain === 'number' ? { gainDb: item.NormalizationGain } : {}),
    ...(typeof item.PlaylistItemId === 'string' ? { playlistEntryId: item.PlaylistItemId } : {}),
  };
}

export function parseItemsResponse(
  payload: unknown,
  connection: JellyfinConnection,
): ParseResult<readonly Track[]> {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const items = (payload as Record<string, unknown>).Items;
  if (!Array.isArray(items)) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const tracks = items
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => toTrack(item, connection))
    .filter((track): track is Track => track !== null);
  return { ok: true, value: tracks };
}

export function parseItemIdsResponse(payload: unknown): ParseResult<readonly string[]> {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const items = (payload as Record<string, unknown>).Items;
  if (!Array.isArray(items)) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  return {
    ok: true,
    value: items.flatMap((item): string[] => {
      if (typeof item !== 'object' || item === null) return [];
      const record = item as Record<string, unknown>;
      return typeof record.Id === 'string' && typeof record.Name === 'string' ? [record.Id] : [];
    }),
  };
}

const CLIENT_NAME = 'Musica';
const CLIENT_VERSION = '1.0.0';
const DEVICE_NAME = 'Musica App';

export function buildAuthHeader(options: { deviceId: string; token?: string }): string {
  const fields = [
    `Client="${CLIENT_NAME}"`,
    `Device="${DEVICE_NAME}"`,
    `DeviceId="${options.deviceId}"`,
    `Version="${CLIENT_VERSION}"`,
  ];
  if (options.token) {
    fields.push(`Token="${options.token}"`);
  }
  return `MediaBrowser ${fields.join(', ')}`;
}

export function parseAuthResponse(
  payload: unknown,
): ParseResult<{ token: string; userId: string }> {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const record = payload as Record<string, unknown>;
  const token = record.AccessToken;
  const user = record.User as Record<string, unknown> | undefined;
  const userId = user?.Id;

  if (typeof token !== 'string' || typeof userId !== 'string') {
    return { ok: false, error: RemoteSourceMessage.invalidCredentials };
  }
  return { ok: true, value: { token, userId } };
}

export function parseCountResponse(payload: unknown): ParseResult<number> {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const count = (payload as Record<string, unknown>).TotalRecordCount;
  if (typeof count !== 'number') {
    return { ok: false, error: RemoteSourceMessage.trackCountUnavailable };
  }
  return { ok: true, value: count };
}

export function parsePlaylistsResponse(payload: unknown): ParseResult<readonly PlaylistSummary[]> {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  const items = (payload as Record<string, unknown>).Items;
  if (!Array.isArray(items)) {
    return { ok: false, error: RemoteSourceMessage.unexpectedResponse };
  }
  return {
    ok: true,
    value: items.flatMap((item): PlaylistSummary[] => {
      if (typeof item !== 'object' || item === null) return [];
      const record = item as Record<string, unknown>;
      if (typeof record.Id !== 'string' || typeof record.Name !== 'string') return [];
      return [
        {
          id: record.Id,
          name: record.Name,
          trackCount: typeof record.ChildCount === 'number' ? record.ChildCount : 0,
        },
      ];
    }),
  };
}
