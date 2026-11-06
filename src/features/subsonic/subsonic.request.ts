import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import { readJson } from '@/shared/remote-source/read-json';

import { buildAuthParams } from './subsonic.service';
import type { SubsonicConnection } from './subsonic.types';

type SubsonicAuth = {
  readonly username: string;
  readonly token: string;
  readonly salt: string;
};

export async function requestSubsonic<T>(
  serverUrl: string,
  method: string,
  auth: SubsonicAuth,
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

export function connectionAuth(connection: SubsonicConnection): SubsonicAuth {
  return {
    username: connection.username,
    token: connection.token,
    salt: connection.salt,
  };
}
