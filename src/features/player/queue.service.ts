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

export function moveTrackNext(
  queue: readonly Track[],
  currentTrackId: string,
  nextTrackId: string,
): readonly Track[] {
  if (currentTrackId === nextTrackId) return queue;

  const currentIndex = queue.findIndex((track) => track.id === currentTrackId);
  const nextIndex = queue.findIndex((track) => track.id === nextTrackId);
  const nextTrack = queue[nextIndex];
  if (currentIndex === -1 || nextIndex === -1 || !nextTrack) return queue;
  if (nextIndex === currentIndex + 1) return queue;

  const reorderedQueue = [...queue.slice(0, nextIndex), ...queue.slice(nextIndex + 1)];
  const reorderedCurrentIndex = reorderedQueue.findIndex((track) => track.id === currentTrackId);

  return [
    ...reorderedQueue.slice(0, reorderedCurrentIndex + 1),
    nextTrack,
    ...reorderedQueue.slice(reorderedCurrentIndex + 1),
  ];
}

export function removeUpcomingTrack(
  queue: readonly Track[],
  currentTrackId: string,
  trackIdToRemove: string,
): readonly Track[] {
  const currentIndex = queue.findIndex((track) => track.id === currentTrackId);
  const trackIndex = queue.findIndex((track) => track.id === trackIdToRemove);
  if (currentIndex === -1 || trackIndex <= currentIndex) return queue;

  return [...queue.slice(0, trackIndex), ...queue.slice(trackIndex + 1)];
}
