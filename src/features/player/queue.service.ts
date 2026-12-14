import type { Track } from '@/shared/types/track';

import { shuffle } from '@/shared/utils/shuffle';

/** A shared empty track list, so empty fallbacks keep a stable identity. */
export const EMPTY_TRACKS: readonly Track[] = [];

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

/** The tracks before and after `trackId` in `queue`; both empty when it is not in the queue. */
export function splitQueueAt(
  queue: readonly Track[],
  trackId: string,
): { readonly before: readonly Track[]; readonly after: readonly Track[] } {
  const index = queue.findIndex((track) => track.id === trackId);
  if (index === -1) return { before: EMPTY_TRACKS, after: EMPTY_TRACKS };

  return { before: queue.slice(0, index), after: queue.slice(index + 1) };
}

export type ContinueQueueOptions = {
  readonly currentTrackId: string;
  readonly random?: () => number;
};

/**
 * Once `currentTrackId` is the last track in `queue`, a fresh shuffled round of
 * the other `tracks` follows it so listening never runs dry. Otherwise `queue`
 * is returned unchanged.
 */
export function continueQueue(
  queue: readonly Track[],
  tracks: readonly Track[],
  { currentTrackId, random = Math.random }: ContinueQueueOptions,
): readonly Track[] {
  const currentTrack = queue.at(-1);
  const roundTracks = nextRoundTracks(queue, tracks, currentTrackId);
  if (!currentTrack || roundTracks.length === 0) return queue;

  return [currentTrack, ...shuffle(roundTracks, random)];
}

/** The round that follows `basis` once its last track plays; `basis` itself when none can follow. */
export type DrawRound = (basis: readonly Track[], tracks: readonly Track[]) => readonly Track[];

/**
 * `continueQueue` from the last track of each basis, drawn once per basis order. The native
 * window's padded rounds, its next entry and a later commit therefore agree on every round.
 */
export function createRoundDrawer(random: () => number = Math.random): DrawRound {
  const rounds = new WeakMap<readonly Track[], readonly Track[]>();
  return (basis, tracks) => {
    const drawn = rounds.get(basis);
    if (drawn) return drawn;

    const lastTrack = basis.at(-1);
    const round = lastTrack
      ? continueQueue(basis, tracks, { currentTrackId: lastTrack.id, random })
      : basis;
    rounds.set(basis, round);
    return round;
  };
}

/**
 * `queue` followed by the rounds `drawRound` continues it with, each drawn from the round before,
 * until it holds `length` tracks or no round follows.
 */
export function extendWithRounds(
  queue: readonly Track[],
  length: number,
  drawRound: (basis: readonly Track[]) => readonly Track[],
): readonly Track[] {
  let extended = queue;
  let basis = queue;
  while (extended.length < length) {
    const round = drawRound(basis);
    if (round === basis) return extended;
    extended = [...extended, ...round.slice(1)];
    basis = round;
  }
  return extended;
}

/** The source tracks a new round would play, or none while the queue still has tracks ahead. */
export function nextRoundTracks(
  queue: readonly Track[],
  tracks: readonly Track[],
  currentTrackId: string,
): readonly Track[] {
  if (queue.at(-1)?.id !== currentTrackId) return [];

  return tracks.filter((track) => track.id !== currentTrackId);
}

/** Whether next can play: an upcoming track, or a new round once the last track is playing. */
export function hasNextTrack(
  queue: readonly Track[],
  tracks: readonly Track[],
  currentTrackId: string | null,
): boolean {
  if (currentTrackId === null) return false;

  return (
    stepQueue(queue, currentTrackId, 1) !== null ||
    nextRoundTracks(queue, tracks, currentTrackId).length > 0
  );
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

export function moveTrackToIndex(
  tracks: readonly Track[],
  trackId: string,
  targetIndex: number,
): readonly Track[] {
  const currentIndex = tracks.findIndex((track) => track.id === trackId);
  if (
    currentIndex === -1 ||
    !Number.isInteger(targetIndex) ||
    targetIndex < 0 ||
    targetIndex >= tracks.length ||
    currentIndex === targetIndex
  ) {
    return tracks;
  }

  const nextTracks = [...tracks];
  const [track] = nextTracks.splice(currentIndex, 1);
  if (!track) return tracks;
  nextTracks.splice(targetIndex, 0, track);
  return nextTracks;
}

export type UpcomingMove = {
  readonly trackIdToMove: string;
  readonly targetIndex: number;
};

export function moveUpcomingTrack(
  queue: readonly Track[],
  currentTrackId: string,
  { trackIdToMove, targetIndex }: UpcomingMove,
): readonly Track[] {
  const currentIndex = queue.findIndex((track) => track.id === currentTrackId);
  if (currentIndex === -1) return queue;

  const upcomingTracks = queue.slice(currentIndex + 1);
  const nextUpcomingTracks = moveTrackToIndex(upcomingTracks, trackIdToMove, targetIndex);
  if (nextUpcomingTracks === upcomingTracks) return queue;

  return [...queue.slice(0, currentIndex + 1), ...nextUpcomingTracks];
}

/** Whether two track lists hold the same tracks with the same playback-relevant fields. */
export function tracksMatch(left: readonly Track[], right: readonly Track[]): boolean {
  if (left.length !== right.length) return false;

  return left.every((leftTrack, index) => {
    const rightTrack = right[index];
    return (
      rightTrack !== undefined &&
      leftTrack.id === rightTrack.id &&
      leftTrack.uri === rightTrack.uri &&
      leftTrack.title === rightTrack.title &&
      leftTrack.artist === rightTrack.artist &&
      leftTrack.durationMs === rightTrack.durationMs &&
      leftTrack.artworkUrl === rightTrack.artworkUrl &&
      leftTrack.lyrics === rightTrack.lyrics &&
      leftTrack.lyricsUri === rightTrack.lyricsUri &&
      leftTrack.format === rightTrack.format &&
      leftTrack.downloadedAt === rightTrack.downloadedAt
    );
  });
}
