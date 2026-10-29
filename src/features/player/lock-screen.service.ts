import type { LockScreenMetadata } from '@/lib/audio-playlist';
import type { Track } from '@/shared/types/track';

/** Lock screen metadata for `track`; absent fields are omitted rather than sent as placeholders. */
export function lockScreenMetadata(track: Track): LockScreenMetadata {
  return {
    title: track.title,
    ...(track.artist?.trim() ? { artist: track.artist } : {}),
    ...(track.artworkUrl ? { artworkUrl: track.artworkUrl } : {}),
  };
}
