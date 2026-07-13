import * as Crypto from 'expo-crypto';

import { buildAuthParams, parsePingResponse, parseScanCount } from '@/features/subsonic/subsonic.service';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/remote-source.types';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Subsonic token auth: salt is random, token = md5(password + salt). */
export async function createAuth(
  password: string,
): Promise<{ salt: string; token: string }> {
  const salt = toHex(Crypto.getRandomBytes(8));
  const token = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, password + salt);
  return { salt, token };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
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

export async function fetchScanCount(
  connection: SubsonicConnection,
): Promise<ParseResult<number>> {
  const params = buildAuthParams({
    username: connection.username,
    token: connection.token,
    salt: connection.salt,
  });
  try {
    const response = await fetch(`${connection.serverUrl}/rest/getScanStatus.view?${params}`);
    if (!response.ok) {
      return { ok: false, error: RemoteSourceMessage.invalidSession };
    }
    return parseScanCount(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}
