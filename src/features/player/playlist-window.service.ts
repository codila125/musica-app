import type { Track } from '@/shared/types/track';

/** Native moves kept as history before a full reload bounds it (iOS keeps every played item). */
export const MAX_WINDOW_HISTORY = 20;

export type TrackNeighbours = { readonly previous: Track | null; readonly next: Track | null };
export type WindowEntry = { readonly track: Track; readonly uri: string };
export type PlaylistWindow = {
  readonly entries: readonly WindowEntry[];
  readonly currentIndex: number;
};
export type ResolveUri = (track: Track) => string;

/** `[previous?, current, next?]`, with each URI resolved once. */
export function buildPlaylistWindow(
  current: Track,
  neighbours: TrackNeighbours,
  resolveUri: ResolveUri,
): PlaylistWindow {
  const tracks = [neighbours.previous, current, neighbours.next].filter(
    (track): track is Track => track !== null,
  );
  return {
    entries: tracks.map((track) => ({ track, uri: resolveUri(track) })),
    currentIndex: neighbours.previous === null ? 0 : 1,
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
  const expectedTrack = step === 1 ? expected.next : expected.previous;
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

/** Makes the entries after the current one exactly `[next]` (or none), comparing track id and resolved URI. */
export function reconcileUpcoming(
  window: PlaylistWindow,
  next: Track | null,
  resolveUri: ResolveUri,
): UpcomingChange {
  const upcoming = window.entries.slice(window.currentIndex + 1);
  const desired: readonly WindowEntry[] = next ? [{ track: next, uri: resolveUri(next) }] : [];
  const isMatch =
    upcoming.length === desired.length &&
    upcoming.every(
      (entry, index) =>
        entry.track.id === desired[index]?.track.id && entry.uri === desired[index]?.uri,
    );
  if (isMatch) return { kind: 'unchanged' };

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
