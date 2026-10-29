import type { Track } from '@/shared/types/track';

/** Native moves kept as history before a full reload bounds it (iOS keeps every played item). */
export const MAX_WINDOW_HISTORY = 20;
/** History tracks a full load puts behind the current one, so remote Previous can step back. */
export const MAX_LOADED_HISTORY = 5;
/**
 * Native items a load fills, history included. The media session only learns the timeline when it
 * is built, so native moves walk a timeline that is already loaded, and every later load fits the
 * first one (ADR-9). Measured at about 100 ms for 26 items in a debug build.
 */
export const MAX_WINDOW_SIZE = 31;

/** The playing order around a track: `before` ends with the previous track, `after` starts with the next. */
export type TrackNeighbours = {
  readonly before: readonly Track[];
  readonly after: readonly Track[];
};
export type WindowEntry = { readonly track: Track; readonly uri: string };
export type PlaylistWindow = {
  readonly entries: readonly WindowEntry[];
  readonly currentIndex: number;
};
export type ResolveUri = (track: Track) => string;

function toEntries(tracks: readonly Track[], resolveUri: ResolveUri): readonly WindowEntry[] {
  return tracks.map((track) => ({ track, uri: resolveUri(track) }));
}

/** `[...history, current, ...upcoming]` up to MAX_WINDOW_SIZE entries, with each URI resolved once. */
export function buildPlaylistWindow(
  current: Track,
  neighbours: TrackNeighbours,
  resolveUri: ResolveUri,
): PlaylistWindow {
  const history = neighbours.before.slice(-MAX_LOADED_HISTORY);
  const upcoming = neighbours.after.slice(0, MAX_WINDOW_SIZE - 1 - history.length);
  return {
    entries: toEntries([...history, current, ...upcoming], resolveUri),
    currentIndex: history.length,
  };
}

export type NativeMove =
  | { readonly kind: 'unchanged' }
  | {
      readonly kind: 'adopt';
      readonly step: 1 | -1;
      readonly track: Track;
      readonly window: PlaylistWindow;
    }
  | { readonly kind: 'correct'; readonly step: 1 | -1; readonly track: Track | null }
  | { readonly kind: 'unexpected'; readonly nativeIndex: number };

/** Maps the live native index to what JS must do, judged by track identity against `expected`. */
export function resolveNativeMove(
  window: PlaylistWindow,
  nativeIndex: number,
  expected: TrackNeighbours,
): NativeMove {
  if (nativeIndex === window.currentIndex) return { kind: 'unchanged' };

  const entry = window.entries[nativeIndex];
  if (entry === undefined || Math.abs(nativeIndex - window.currentIndex) > 1) {
    return { kind: 'unexpected', nativeIndex };
  }

  const step = nativeIndex > window.currentIndex ? 1 : -1;
  const expectedTrack = (step === 1 ? expected.after[0] : expected.before.at(-1)) ?? null;
  if (entry.track.id === expectedTrack?.id) {
    return {
      kind: 'adopt',
      step,
      track: entry.track,
      window: { ...window, currentIndex: nativeIndex },
    };
  }
  return { kind: 'correct', step, track: expectedTrack };
}

export type UpcomingChange =
  | { readonly kind: 'unchanged' }
  | {
      readonly kind: 'replace';
      readonly uris: readonly string[];
      readonly window: PlaylistWindow;
    };

function sameEntries(left: readonly WindowEntry[], right: readonly WindowEntry[]): boolean {
  return (
    left.length === right.length &&
    left.every(
      (entry, index) =>
        entry.track.id === right[index]?.track.id && entry.uri === right[index]?.uri,
    )
  );
}

function sameTracks(entries: readonly WindowEntry[], tracks: readonly Track[]): boolean {
  return (
    entries.length === tracks.length &&
    entries.every((entry, index) => entry.track.id === tracks[index]?.id)
  );
}

/**
 * Keeps the entries after the current one a prefix of `upcoming`, comparing track id and resolved
 * URI. A matching tail is left alone. A tail whose tracks differ (a JS queue edit or mode change)
 * is refilled up to MAX_WINDOW_SIZE entries now, so no later native move has to grow it. A tail
 * whose tracks match but whose URIs differ (a background cache swap) keeps its length.
 */
export function reconcileUpcoming(
  window: PlaylistWindow,
  upcoming: readonly Track[],
  resolveUri: ResolveUri,
): UpcomingChange {
  const tail = window.entries.slice(window.currentIndex + 1);
  const room = Math.max(MAX_WINDOW_SIZE - 1 - window.currentIndex, 0);
  const hasSameTracks = tail.length > 0 && sameTracks(tail, upcoming.slice(0, tail.length));
  const desired = toEntries(upcoming.slice(0, hasSameTracks ? tail.length : room), resolveUri);
  if (sameEntries(tail, desired)) return { kind: 'unchanged' };

  return {
    kind: 'replace',
    uris: desired.map((entry) => entry.uri),
    window: {
      ...window,
      entries: [...window.entries.slice(0, window.currentIndex + 1), ...desired],
    },
  };
}

export function hasLongHistory(window: PlaylistWindow): boolean {
  return window.currentIndex > MAX_WINDOW_HISTORY;
}

/** Whether native sits on the window's current entry with nothing queued after it. */
export function isAtWindowEnd(window: PlaylistWindow, nativeIndex: number): boolean {
  return nativeIndex === window.currentIndex && window.currentIndex === window.entries.length - 1;
}
