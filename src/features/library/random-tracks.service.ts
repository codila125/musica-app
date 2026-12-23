import { fetchRandomItems } from '@/features/jellyfin/jellyfin.client';
import { fetchRandomSongs } from '@/features/subsonic/subsonic.client';
import { fetchAudioAssetMetadata, fetchAudioAssetsByIds } from '@/lib/media-library';
import { unwrapParseResult } from '@/shared/remote-source/parse-result';
import type { Track } from '@/shared/types/track';
import { sampleRandom } from '@/shared/utils/sample-random';

import { toTracks } from './library.service';
import type { MusicSource } from './library.types';
import { withRemoteConnection } from './remote-connection';

export const RANDOM_QUEUE_SIZE = 50;
/** How many are drawn to top up a queue. Most may have played already. */
export const RANDOM_REFILL_SIZE = 200;

/** A random queue from `source`, leaving out `excludedTrackId`; empty when the library has none. */
export async function fetchRandomTracks(
  source: MusicSource,
  excludedTrackId: string | null,
  count: number = RANDOM_QUEUE_SIZE,
): Promise<readonly Track[]> {
  if (source === 'local') return fetchRandomLocalTracks(excludedTrackId, count);

  const tracks = await withRemoteConnection(source, {
    jellyfin: async (connection) => unwrapParseResult(await fetchRandomItems(connection, count)),
    subsonic: async (connection) => unwrapParseResult(await fetchRandomSongs(connection, count)),
  });
  return tracks.filter((track) => track.id !== excludedTrackId);
}

async function fetchRandomLocalTracks(
  excludedTrackId: string | null,
  count: number,
): Promise<readonly Track[]> {
  const assets = sampleRandom(await fetchAudioAssetMetadata(), {
    count,
    excludedId: excludedTrackId,
  });
  return toTracks(await fetchAudioAssetsByIds(assets.map((asset) => asset.id)));
}
