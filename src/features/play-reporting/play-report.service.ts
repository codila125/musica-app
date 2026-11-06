import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import { markTrackPlayed } from '@/features/jellyfin/jellyfin.client';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { scrobbleTrack } from '@/features/subsonic/subsonic.client';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { loadConnection } from '@/lib/secure-credentials';
import type { ParseResult } from '@/shared/remote-source/parse-result';
import type { Track } from '@/shared/types/track';

/** Whether `track` streams from `serverUrl`. Downloads keep their stream URI, so they match too. */
function isServedBy(track: Track, serverUrl: string): boolean {
  return track.uri.startsWith(`${serverUrl}/`);
}

function assertReported(track: Track, result: ParseResult<true>): void {
  if (!result.ok) throw new Error(`Could not report the play of ${track.id}: ${result.error}`);
}

/** Tells the server `track` streams from that it was heard at `playedAtMs`. Device files are skipped. */
export async function reportPlay(track: Track, playedAtMs: number): Promise<void> {
  const [jellyfin, subsonic] = await Promise.all([
    loadConnection<JellyfinConnection>(jellyfinAdapter.storageKey),
    loadConnection<SubsonicConnection>(subsonicAdapter.storageKey),
  ]);
  if (jellyfin !== null && isServedBy(track, jellyfin.serverUrl)) {
    assertReported(track, await markTrackPlayed(jellyfin, track.id, playedAtMs));
    return;
  }
  if (subsonic !== null && isServedBy(track, subsonic.serverUrl)) {
    assertReported(track, await scrobbleTrack(subsonic, track.id, playedAtMs));
  }
}
