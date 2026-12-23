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
 * Once `currentTrackId` is the last track in `queue`, a fresh round of every other song in `queue`
 * and `tracks` follows it so listening never runs dry. The songs heard longest ago come first.
 * Otherwise `queue` is returned unchanged.
 */
export function continueQueue(
  queue: readonly Track[],
  tracks: readonly Track[],
  { currentTrackId, random = Math.random }: ContinueQueueOptions,
): readonly Track[] {
  const currentTrack = queue.at(-1);
  const roundTracks = nextRoundTracks(queue, tracks, currentTrackId);
  if (!currentTrack || roundTracks.length === 0) return queue;

  // In a very short round nothing would change places if it were split.
  const isShort = roundTracks.length < 4;
  const half = isShort ? roundTracks.length : Math.ceil(roundTracks.length / 2);
  return [
    currentTrack,
    ...shuffle(roundTracks.slice(0, half), random),
    ...shuffle(roundTracks.slice(half), random),
  ];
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

/**
 * The songs a new round would play, those not heard yet first and the last one heard at the end;
 * none while the queue still has tracks ahead.
 */
export function nextRoundTracks(
  queue: readonly Track[],
  tracks: readonly Track[],
  currentTrackId: string,
): readonly Track[] {
  if (queue.at(-1)?.id !== currentTrackId) return [];

  const queued = new Set(queue.map((track) => track.id));
  return [...tracks.filter((track) => !queued.has(track.id)), ...queue.slice(0, -1)];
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

/** Lines `track` up right after the current one, also when it comes from another list. */
export function insertTrackNext(
  queue: readonly Track[],
  currentTrackId: string,
  track: Track,
): readonly Track[] {
  const { before, after } = splitQueueAt(queue, currentTrackId);
  const currentTrack = queue[before.length];
  if (currentTrack?.id !== currentTrackId || currentTrackId === track.id) return queue;
  if (after[0]?.id === track.id) return queue;

  const isOther = ({ id }: Track): boolean => id !== track.id;
  return [...before.filter(isOther), currentTrack, track, ...after.filter(isOther)];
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
