import type { Track } from '@/shared/types/track';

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
  count: number,
): readonly Track[] {
  const index = queue.findIndex((track) => track.id === currentTrackId);
  if (index === -1) return [];

  return queue.slice(index + 1, index + 1 + count).filter(isRemote);
}
