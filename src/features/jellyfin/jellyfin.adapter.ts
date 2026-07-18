import * as Crypto from 'expo-crypto';

import { authenticate, fetchAudioCount, fetchItems } from '@/lib/jellyfin';
import { normalizeServerUrl } from '@/shared/remote-source/normalize-url';
import type {
  RemoteCredentials,
  RemoteSourceAdapter,
  TrackPage,
} from '@/shared/remote-source/remote-source.types';

import type { JellyfinConnection } from './jellyfin.types';

function createDeviceId(): string {
  return `Musica-${Crypto.randomUUID()}`;
}

export const jellyfinAdapter: RemoteSourceAdapter<JellyfinConnection> = {
  name: 'Jellyfin',
  storageKey: 'jellyfin.connection',

  async connect(credentials: RemoteCredentials) {
    const serverUrl = normalizeServerUrl(credentials.serverUrl);
    const deviceId = createDeviceId();

    const auth = await authenticate({ ...credentials, serverUrl }, deviceId);
    if (!auth.ok) {
      return { ok: false, error: auth.error };
    }

    const connection: JellyfinConnection = {
      serverUrl,
      userId: auth.value.userId,
      token: auth.value.token,
      deviceId,
    };

    const count = await fetchAudioCount(connection);
    if (!count.ok) {
      return { ok: false, error: count.error };
    }
    return { ok: true, connection, trackCount: count.value };
  },

  async reconnect(connection: JellyfinConnection) {
    const count = await fetchAudioCount(connection);
    return count.ok ? { ok: true, trackCount: count.value } : { ok: false };
  },

  async fetchTracks(connection: JellyfinConnection, page: TrackPage) {
    const result = await fetchItems(connection, page);
    return result.ok ? result.value : [];
  },
};
