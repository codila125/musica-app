import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/remote-source.types';

const API_VERSION = '1.16.1';
const CLIENT_NAME = 'Musica';

export function buildAuthParams(auth: {
  username: string;
  token: string;
  salt: string;
}): string {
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

function readResponse(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const body = (payload as Record<string, unknown>)['subsonic-response'];
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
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
    return { ok: false, error: 'Could not read the track count.' };
  }
  return { ok: true, value: count };
}
