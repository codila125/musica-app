import type { Track } from '@/shared/types/track';
import type { PlaybackMode } from './player.service';

const MAX_PREFETCH_BYTES = 16 * 1024 * 1024;
const ESTIMATED_BYTES_PER_MILLISECOND = 40;
// Estimate compressed audio at 320 kbps; lossless formats remain streaming-only.
const LOSSLESS_FORMATS = new Set(['FLAC', 'WAV', 'AIFF', 'ALAC', 'DSF']);
type PrefetchPolicy = {
  readonly count: number;
  readonly playbackMode: PlaybackMode;
  readonly isAllowed: boolean;
};

function isRemote(track: Track): boolean {
  return track.uri.startsWith('http://') || track.uri.startsWith('https://');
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
  const index = queue.findIndex((track) => track.id === currentTrackId);
  if (index === -1) return [];

  return queue
    .slice(index + 1, index + 1 + count)
    .filter(
      (track) =>
        isRemote(track) &&
        !LOSSLESS_FORMATS.has(track.format?.toUpperCase() ?? '') &&
        track.durationMs > 0 &&
        track.durationMs * ESTIMATED_BYTES_PER_MILLISECOND <= MAX_PREFETCH_BYTES,
    );
}
