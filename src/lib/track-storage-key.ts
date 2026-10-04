import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { Track } from '@/shared/types/track';

const TRACK_KEYS = new WeakMap<Track, string>();

export function trackStorageKey(track: Track): string {
  const existing = TRACK_KEYS.get(track);
  if (existing) return existing;

  const url = new URL(track.uri);
  // Authentication tokens rotate; source path, account and track ID identify the audio.
  const identity = JSON.stringify([
    track.id,
    url.protocol,
    url.host,
    url.pathname,
    url.searchParams.get('u'),
  ]);
  const key = bytesToHex(sha256(utf8ToBytes(identity)));
  TRACK_KEYS.set(track, key);
  return key;
}
