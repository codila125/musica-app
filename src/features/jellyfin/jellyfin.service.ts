import type { ParseResult } from './jellyfin.types';

const CLIENT_NAME = 'Musica';
const CLIENT_VERSION = '1.0.0';
const DEVICE_NAME = 'Musica App';

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withScheme.replace(/\/+$/, '');
}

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

export function parseAuthResponse(payload: unknown): ParseResult<{ token: string; userId: string }> {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: 'Unexpected response from server.' };
  }
  const record = payload as Record<string, unknown>;
  const token = record.AccessToken;
  const user = record.User as Record<string, unknown> | undefined;
  const userId = user?.Id;

  if (typeof token !== 'string' || typeof userId !== 'string') {
    return { ok: false, error: 'Login failed. Check your username and password.' };
  }
  return { ok: true, value: { token, userId } };
}

export function parseCountResponse(payload: unknown): ParseResult<number> {
  if (typeof payload !== 'object' || payload === null) {
    return { ok: false, error: 'Unexpected response from server.' };
  }
  const count = (payload as Record<string, unknown>).TotalRecordCount;
  if (typeof count !== 'number') {
    return { ok: false, error: 'Could not read the track count.' };
  }
  return { ok: true, value: count };
}
