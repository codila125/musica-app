import { failedResponseMessage, RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import { readJson } from '@/shared/remote-source/read-json';

import { buildAuthParams, refusalIn } from './subsonic.service';
import type { SubsonicConnection } from './subsonic.types';

type SubsonicRequest<T> = {
  readonly method: string;
  readonly query: Readonly<Record<string, string>>;
  readonly parse: (payload: unknown) => ParseResult<T>;
  readonly signal?: AbortSignal;
};

export async function requestSubsonic<T>(
  connection: SubsonicConnection,
  { method, query, parse, signal }: SubsonicRequest<T>,
): Promise<ParseResult<T>> {
  const params = new URLSearchParams(buildAuthParams(connection));
  for (const [key, value] of Object.entries(query)) params.set(key, value);
  try {
    const response = await fetch(
      `${connection.serverUrl}/rest/${method}.view?${params.toString()}`,
      {
        signal,
      },
    );
    if (!response.ok) return { ok: false, error: failedResponseMessage(response) };
    const payload = await readJson(response);
    const refusal = refusalIn(payload);
    return refusal === null ? parse(payload) : { ok: false, error: refusal };
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}
