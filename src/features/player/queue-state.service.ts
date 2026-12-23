import type { Track } from '@/shared/types/track';
import { shuffle } from '@/shared/utils/shuffle';

import type { PlaybackMode } from './player.service';
import { insertTrackNext, tracksMatch } from './queue.service';

/** What a page shows and wants to play from. */
export type QueueList = {
  readonly tracks: readonly Track[];
  readonly playbackMode: PlaybackMode;
  /** Mixed already by the Shuffle button, so it plays in this order in every mode. */
  readonly isRandom: boolean;
  /** What a search found, or a list still loading, which must not replace what already plays. */
  readonly isPassing: boolean;
  /** Whether the page has not loaded its last songs yet. */
  readonly hasMore: boolean;
};

export type QueueState = {
  readonly tracks: readonly Track[];
  readonly playbackMode: PlaybackMode;
  readonly isRandom: boolean;
  /** Everything in playing order: the songs already heard, the current one and those to come. */
  readonly playbackTracks: readonly Track[];
  /** Songs that were added so shuffle does not run out, and that the page has not loaded. */
  readonly drawn: readonly Track[];
  /** The page's newer list, held back until the listener picks a song from it. */
  readonly waiting: QueueList | null;
};

function idsOf(tracks: readonly Track[]): ReadonlySet<string> {
  return new Set(tracks.map((track) => track.id));
}

/** A song that is in a playlist twice plays once: the queue finds its place by id. */
function uniqueTracks(tracks: readonly Track[]): readonly Track[] {
  const seen = new Set<string>();
  const unique = tracks.filter((track) => !seen.has(track.id) && seen.add(track.id));
  return unique.length === tracks.length ? tracks : unique;
}

export function createQueue(list: QueueList): QueueState {
  const tracks = uniqueTracks(list.tracks);
  const isMixed = list.playbackMode === 'shuffle' && !list.isRandom;
  return {
    tracks,
    playbackMode: list.playbackMode,
    isRandom: list.isRandom,
    playbackTracks: isMixed ? shuffle(tracks) : tracks,
    drawn: [],
    waiting: null,
  };
}

/** `order` with the songs that were lined up from elsewhere still right after the playing one. */
function keepGuests(
  queue: QueueState,
  order: readonly Track[],
  playingId: string,
): readonly Track[] {
  const known = idsOf([...queue.tracks, ...queue.drawn, ...order]);
  const playingAt = queue.playbackTracks.findIndex((track) => track.id === playingId);
  const guests = queue.playbackTracks.slice(playingAt + 1).filter((track) => !known.has(track.id));
  if (guests.length === 0) return order;
  const insertAt = order.findIndex((track) => track.id === playingId) + 1;
  return [...order.slice(0, insertAt), ...guests, ...order.slice(insertAt)];
}

function mixAfter(tracks: readonly Track[], first: Track): readonly Track[] {
  return [first, ...shuffle(tracks.filter((track) => track.id !== first.id))];
}

/** Changes the mode without playing a song again that could still wait for its turn. */
export function changeQueueMode(
  queue: QueueState,
  playbackMode: PlaybackMode,
  playingId: string | null,
): QueueState {
  if (queue.playbackMode === playbackMode) return queue;
  // Repeat only holds the current song, so the order is still there when it ends.
  if (queue.isRandom || playbackMode === 'repeat') return { ...queue, playbackMode };

  const playing = queue.playbackTracks.find((track) => track.id === playingId);
  const order = playbackMode === 'normal' ? queue.tracks : mixed(queue.tracks, playing);
  const playbackTracks = playing ? keepGuests(queue, order, playing.id) : order;
  return { ...queue, playbackMode, playbackTracks };
}

function mixed(tracks: readonly Track[], playing: Track | undefined): readonly Track[] {
  return playing ? mixAfter(tracks, playing) : shuffle(tracks);
}

/** Takes the page's current list. The queue that plays keeps its order wherever it can. */
export function updateQueue(
  queue: QueueState,
  list: QueueList,
  playingId: string | null,
): QueueState {
  const tracks = uniqueTracks(list.tracks);
  const hasSameTracks = queue.isRandom === list.isRandom && tracksMatch(queue.tracks, tracks);
  const isPlayingHere = queue.playbackTracks.some((track) => track.id === playingId);
  if (!isPlayingHere || playingId === null) {
    return hasSameTracks && queue.playbackMode === list.playbackMode ? queue : createQueue(list);
  }

  const current = changeQueueMode(queue, list.playbackMode, playingId);
  if (hasSameTracks) return current.waiting === null ? current : { ...current, waiting: null };
  if (list.isRandom) return createQueue(list);

  // The page started again from its first songs, as it does when a search is closed.
  if (list.hasMore && !queue.isRandom && startsWith(queue.tracks, tracks)) return current;

  const isLoadedFurther = startsWith(tracks, queue.tracks);
  const hasLostPlaying = !tracks.some((track) => track.id === playingId);
  if (queue.isRandom || hasLostPlaying || (list.isPassing && !isLoadedFurther)) {
    const isHeldAlready = queue.waiting?.tracks === list.tracks && current === queue;
    return isHeldAlready ? queue : { ...current, waiting: list };
  }
  return mergeTracks(current, tracks, playingId);
}

function startsWith(tracks: readonly Track[], start: readonly Track[]): boolean {
  return start.every((track, index) => track.id === tracks[index]?.id);
}

function mergeTracks(queue: QueueState, tracks: readonly Track[], playingId: string): QueueState {
  const latest = new Map(tracks.map((track) => [track.id, track]));
  const before = idsOf(queue.tracks);
  const isShuffled = queue.playbackMode === 'shuffle';
  const kept = queue.tracks.filter((track) => latest.has(track.id));
  // In a list that was sorted anew the songs to come follow the new order.
  if (!isShuffled && !startsWith(tracks, kept)) {
    return {
      ...queue,
      tracks,
      waiting: null,
      playbackTracks: keepGuests(queue, tracks, playingId),
    };
  }

  const ordered = queue.playbackTracks
    .filter((track) => latest.has(track.id) || !before.has(track.id))
    .map((track) => latest.get(track.id) ?? track);
  const queued = idsOf(ordered);
  const added = tracks.filter((track) => !before.has(track.id) && !queued.has(track.id));
  return {
    ...queue,
    tracks,
    waiting: null,
    playbackTracks: [...ordered, ...(isShuffled ? shuffle(added) : added)],
  };
}

function leaveRandom(queue: QueueState): QueueState {
  return queue.isRandom ? { ...queue, isRandom: false } : queue;
}

/**
 * The listener picked `track` on the page, so the page's newest list plays from here on. In a
 * shuffled order it comes right after the playing song, so no other song is skipped.
 */
export function startQueue(queue: QueueState, track: Track, playingId: string | null): QueueState {
  const isWaiting = queue.waiting?.tracks.some(({ id }) => id === track.id) === true;
  const page = isWaiting && queue.waiting ? createQueue(queue.waiting) : leaveRandom(queue);
  const order = page.playbackTracks;
  const hasTrack = order.some(({ id }) => id === track.id);
  if (page.playbackMode !== 'shuffle' && hasTrack) return page;

  const isPlayingHere = order.some(({ id }) => id === playingId);
  const playbackTracks =
    isPlayingHere && playingId !== null
      ? insertTrackNext(order, playingId, track)
      : [track, ...order.filter(({ id }) => id !== track.id)];
  return { ...page, playbackTracks };
}

/** Adds up to `limit` of the `drawn` songs that are not in the queue yet. */
export function extendQueue(queue: QueueState, drawn: readonly Track[], limit: number): QueueState {
  const queued = idsOf(queue.playbackTracks);
  const unheard = uniqueTracks(drawn)
    .filter((track) => !queued.has(track.id))
    .slice(0, limit);
  if (unheard.length === 0) return queue;
  return {
    ...queue,
    drawn: [...queue.drawn, ...unheard],
    playbackTracks: [...queue.playbackTracks, ...unheard],
  };
}
