import type { Track } from '@/shared/types/track';

/**
 * The track one step from `currentTrackId` in `queue`, or null at either end
 * (and when the current track is no longer in the queue).
 */
export function stepQueue(
  queue: readonly Track[],
  currentTrackId: string | null,
  step: 1 | -1,
): Track | null {
  const index = queue.findIndex((track) => track.id === currentTrackId);
  if (index === -1) return null;

  return queue[index + step] ?? null;
}
