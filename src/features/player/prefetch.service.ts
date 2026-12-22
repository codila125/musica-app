import { DEFAULT_CACHE_LIMIT_BYTES } from '@/lib/cache-limit-preference';
import type { Track } from '@/shared/types/track';
import type { PlaybackMode } from './player.service';

// One song may take a quarter of the cache, so preparing it never empties the rest.
const MAX_CACHE_SHARE = 1 / 4;
// Compressed audio at 320 kbps, lossless at CD quality.
const COMPRESSED_BYTES_PER_MILLISECOND = 40;
const LOSSLESS_BYTES_PER_MILLISECOND = 176;
const LOSSLESS_FORMATS = new Set(['FLAC', 'WAV', 'AIFF', 'ALAC', 'DSF']);
type PrefetchPolicy = {
  readonly count: number;
  readonly playbackMode: PlaybackMode;
  readonly isAllowed: boolean;
  readonly cacheLimitBytes: number;
};

function isRemote(track: Track): boolean {
  return track.uri.startsWith('http://') || track.uri.startsWith('https://');
}

/** Lossless songs are too large for the default cache, so they wait for a larger one. */
function fitsInCache(track: Track, cacheLimitBytes: number): boolean {
  const isLossless = LOSSLESS_FORMATS.has(track.format?.toUpperCase() ?? '');
  if (isLossless && cacheLimitBytes <= DEFAULT_CACHE_LIMIT_BYTES) return false;
  const bytesPerMillisecond = isLossless
    ? LOSSLESS_BYTES_PER_MILLISECOND
    : COMPRESSED_BYTES_PER_MILLISECOND;
  return track.durationMs * bytesPerMillisecond <= cacheLimitBytes * MAX_CACHE_SHARE;
}

/**
 * The next `count` remote tracks after `currentTrackId`, in play order.
 * Local tracks need no prefetching, so they are left out.
 */
export function tracksToPrefetch(
  queue: readonly Track[],
  currentTrackId: string | null,
  policy: number | PrefetchPolicy,
): readonly Track[] {
  const count = typeof policy === 'number' ? policy : policy.count;
  if (typeof policy !== 'number' && (!policy.isAllowed || policy.playbackMode === 'repeat'))
    return [];
  const cacheLimitBytes =
    typeof policy === 'number' ? DEFAULT_CACHE_LIMIT_BYTES : policy.cacheLimitBytes;
  const index = queue.findIndex((track) => track.id === currentTrackId);
  if (index === -1) return [];

  return queue
    .slice(index + 1, index + 1 + count)
    .filter(
      (track) => isRemote(track) && track.durationMs > 0 && fitsInCache(track, cacheLimitBytes),
    );
}
