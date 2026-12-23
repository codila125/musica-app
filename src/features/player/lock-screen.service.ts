import type { LockScreenMetadata } from '@/lib/audio-playlist';
import type { Track } from '@/shared/types/track';

/**
 * Lock screen metadata for `track`; absent fields are omitted rather than sent as placeholders.
 * `coverUri` is a file on the phone: other apps can read this, and a server's cover address
 * holds the login.
 */
export function lockScreenMetadata(track: Track, coverUri: string | null): LockScreenMetadata {
  return {
    title: track.title,
    ...(track.artist?.trim() ? { artist: track.artist } : {}),
    ...(coverUri ? { artworkUrl: coverUri } : {}),
  };
}
