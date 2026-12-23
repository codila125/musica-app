import { failedResponseMessage, RemoteSourceMessage } from '@/shared/remote-source/messages';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import { readJson } from '@/shared/remote-source/read-json';

import { buildAuthHeader } from './jellyfin.service';
import type { JellyfinConnection } from './jellyfin.types';

export type JellyfinGet<T> = {
  readonly path: string;
  readonly params: URLSearchParams;
  readonly parse: (payload: unknown) => ParseResult<T>;
  readonly signal?: AbortSignal;
};

/** Sends an authenticated GET and parses the JSON body. */
export async function requestJellyfin<T>(
  connection: JellyfinConnection,
  request: JellyfinGet<T>,
): Promise<ParseResult<T>> {
  try {
    const response = await fetch(
      `${connection.serverUrl}${request.path}?${request.params.toString()}`,
      {
        signal: request.signal,
        headers: {
          Authorization: buildAuthHeader({
            deviceId: connection.deviceId,
            token: connection.token,
          }),
        },
      },
    );
    if (!response.ok) {
      return { ok: false, error: failedResponseMessage(response) };
    }
    return request.parse(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}
