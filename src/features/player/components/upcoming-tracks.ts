import type { Track } from '@/shared/types/track';

const NONE: readonly Track[] = [];

/** The songs after the current one; none when it is not in the queue. */
export function upcomingTracksAfter(
  trackId: string,
  queue: readonly Track[] | undefined,
): readonly Track[] {
  const currentIndex = queue?.findIndex(({ id }) => id === trackId) ?? -1;
  return queue && currentIndex !== -1 ? queue.slice(currentIndex + 1) : NONE;
}
