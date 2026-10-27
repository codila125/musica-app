import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { loadConnection } from '@/lib/secure-credentials';

import type { MusicSource } from './library.types';

export type RemoteMusicSource = Exclude<MusicSource, 'local'>;

export type RemoteOperation<T> = {
  readonly jellyfin: (connection: JellyfinConnection) => Promise<T>;
  readonly subsonic: (connection: SubsonicConnection) => Promise<T>;
};

/** Runs the source's branch of `operation` with its stored connection; rejects when none is stored. */
export async function withRemoteConnection<T>(
  source: RemoteMusicSource,
  operation: RemoteOperation<T>,
): Promise<T> {
  if (source === 'jellyfin') {
    const connection = await loadConnection<JellyfinConnection>(jellyfinAdapter.storageKey);
    if (connection === null) throw new Error('Jellyfin connection is missing.');
    return operation.jellyfin(connection);
  }
  const connection = await loadConnection<SubsonicConnection>(subsonicAdapter.storageKey);
  if (connection === null) throw new Error('Subsonic connection is missing.');
  return operation.subsonic(connection);
}
