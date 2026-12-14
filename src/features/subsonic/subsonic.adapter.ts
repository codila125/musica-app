import { validateServerUrl } from '@/shared/remote-source/normalize-url';
import { unwrapParseResult } from '@/shared/remote-source/parse-result';
import type {
  RemoteCredentials,
  RemoteSourceAdapter,
  TrackPage,
} from '@/shared/remote-source/remote-source.contract';
import { createAuth, fetchScanCount, fetchSongs, ping } from './subsonic.client';

import type { SubsonicConnection } from './subsonic.types';

export const subsonicAdapter: RemoteSourceAdapter<SubsonicConnection> = {
  name: 'Subsonic',
  storageKey: 'subsonic.connection',

  async connect(credentials: RemoteCredentials) {
    const validation = validateServerUrl(credentials.serverUrl);
    if (validation.status === 'invalid') {
      return { ok: false, error: validation.reason };
    }
    const serverUrl = validation.url;
    const { salt, token } = await createAuth(credentials.password);

    const connection: SubsonicConnection = {
      serverUrl,
      username: credentials.username,
      salt,
      token,
    };

    const reachable = await ping(serverUrl, {
      username: connection.username,
      token: connection.token,
      salt: connection.salt,
    });
    if (!reachable.ok) {
      return { ok: false, error: reachable.error };
    }

    const count = await fetchScanCount(connection);
    if (!count.ok) {
      return { ok: false, error: count.error };
    }
    return { ok: true, connection, trackCount: count.value };
  },

  async reconnect(connection: SubsonicConnection) {
    const count = await fetchScanCount(connection);
    return count.ok ? { ok: true, trackCount: count.value } : { ok: false };
  },

  async fetchTracks(connection: SubsonicConnection, page: TrackPage) {
    return unwrapParseResult(await fetchSongs(connection, page));
  },
};
