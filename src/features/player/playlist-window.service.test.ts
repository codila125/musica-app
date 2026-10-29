import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';
import {
  buildPlaylistWindow,
  hasLongHistory,
  isAtWindowEnd,
  MAX_WINDOW_HISTORY,
  type PlaylistWindow,
  reconcileUpcoming,
  resolveNativeMove,
} from './playlist-window.service';

function makeTrack(id: string): Track {
  return { id, uri: `https://music/${id}.mp3`, title: id, durationMs: 1000 };
}

function resolveUri(track: Track): string {
  return `file:///cache/${track.id}.mp3`;
}

function makeWindow(ids: readonly string[], currentIndex: number): PlaylistWindow {
  return {
    entries: ids.map((id) => ({ track: makeTrack(id), uri: resolveUri(makeTrack(id)) })),
    currentIndex,
  };
}

function windowTrackIds(window: PlaylistWindow): readonly string[] {
  return window.entries.map((entry) => entry.track.id);
}

describe('buildPlaylistWindow', () => {
  it('builds [previous, current, next] with the current track at index 1', () => {
    // Given a track with both neighbours
    const neighbours = { previous: makeTrack('a'), next: makeTrack('c') };

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('b'), neighbours, resolveUri);

    // Then the current track sits between its neighbours
    expect(windowTrackIds(window)).toEqual(['a', 'b', 'c']);
    expect(window.currentIndex).toBe(1);
  });

  it('omits a missing previous track and starts at index 0', () => {
    // Given the first track of a queue
    const neighbours = { previous: null, next: makeTrack('b') };

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('a'), neighbours, resolveUri);

    // Then the current track is first
    expect(windowTrackIds(window)).toEqual(['a', 'b']);
    expect(window.currentIndex).toBe(0);
  });

  it('omits a missing next track', () => {
    // Given the last reachable track
    const neighbours = { previous: makeTrack('a'), next: null };

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('b'), neighbours, resolveUri);

    // Then nothing follows the current track
    expect(windowTrackIds(window)).toEqual(['a', 'b']);
    expect(window.currentIndex).toBe(1);
  });

  it('resolves each uri once through resolveUri', () => {
    // Given a uri resolver that counts its calls
    const resolved: string[] = [];
    const countingResolve = (track: Track): string => {
      resolved.push(track.id);
      return resolveUri(track);
    };
    const neighbours = { previous: makeTrack('a'), next: makeTrack('c') };

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('b'), neighbours, countingResolve);

    // Then every entry carries its resolved uri, each resolved exactly once
    expect(window.entries.map((entry) => entry.uri)).toEqual([
      'file:///cache/a.mp3',
      'file:///cache/b.mp3',
      'file:///cache/c.mp3',
    ]);
    expect(resolved).toEqual(['a', 'b', 'c']);
  });
});

describe('resolveNativeMove', () => {
  it('returns unchanged for the same index', () => {
    // Given a window on its middle entry
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When native reports the same index (an echo of our own load)
    const move = resolveNativeMove(window, 1, { previous: makeTrack('a'), next: makeTrack('c') });

    // Then nothing needs doing
    expect(move).toEqual({ kind: 'unchanged' });
  });

  it('adopts a forward move onto the expected next track', () => {
    // Given a window whose next entry is the expected next track
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When native moves forward
    const move = resolveNativeMove(window, 2, { previous: makeTrack('a'), next: makeTrack('c') });

    // Then the move is adopted with the window advanced
    expect(move).toEqual({
      kind: 'adopt',
      step: 1,
      track: makeTrack('c'),
      window: { ...window, currentIndex: 2 },
    });
  });

  it('adopts a backward move onto the expected previous track', () => {
    // Given a window whose previous entry is the expected previous track
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When native moves back
    const move = resolveNativeMove(window, 0, { previous: makeTrack('a'), next: makeTrack('c') });

    // Then the move is adopted with the window moved back
    expect(move).toEqual({
      kind: 'adopt',
      step: -1,
      track: makeTrack('a'),
      window: { ...window, currentIndex: 0 },
    });
  });

  it('corrects a backward move onto history that is not the expected previous track', () => {
    // Given history that no longer matches the queue (shuffle toggled mid-track)
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When native moves back onto the stale entry
    const move = resolveNativeMove(window, 0, { previous: makeTrack('z'), next: makeTrack('c') });

    // Then JS must load the expected previous track
    expect(move).toEqual({ kind: 'correct', step: -1, track: makeTrack('z') });
  });

  it('corrects with null when no previous track is expected', () => {
    // Given native history while the queue has no previous track
    const window = makeWindow(['a', 'b'], 1);

    // When native moves back
    const move = resolveNativeMove(window, 0, { previous: null, next: null });

    // Then JS must reload its own current track
    expect(move).toEqual({ kind: 'correct', step: -1, track: null });
  });

  it('reports unexpected for an out-of-range index', () => {
    // Given a two-entry window on its last entry
    const window = makeWindow(['a', 'b'], 1);

    // When native reports an index past the end
    const move = resolveNativeMove(window, 2, { previous: makeTrack('a'), next: null });

    // Then the index is flagged as unexpected
    expect(move).toEqual({ kind: 'unexpected', nativeIndex: 2 });
  });

  it('reports unexpected for a jump larger than one step', () => {
    // Given a window on its first entry
    const window = makeWindow(['a', 'b', 'c'], 0);

    // When native jumps two entries ahead
    const move = resolveNativeMove(window, 2, { previous: null, next: makeTrack('b') });

    // Then the jump is flagged as unexpected
    expect(move).toEqual({ kind: 'unexpected', nativeIndex: 2 });
  });
});

describe('reconcileUpcoming', () => {
  it('returns unchanged when the tail already matches by id and uri', () => {
    // Given a window whose single upcoming entry is the next track
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When the upcoming entries are reconciled with that same next track
    const change = reconcileUpcoming(window, makeTrack('c'), resolveUri);

    // Then the native tail is left alone
    expect(change).toEqual({ kind: 'unchanged' });
  });

  it('replaces the tail when the next track changed', () => {
    // Given a window whose upcoming entry is no longer the next track
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When the upcoming entries are reconciled with a different next track
    const change = reconcileUpcoming(window, makeTrack('d'), resolveUri);

    // Then the tail becomes the new next track
    expect(change).toEqual({
      kind: 'replace',
      uris: ['file:///cache/d.mp3'],
      window: makeWindow(['a', 'b', 'd'], 1),
    });
  });

  it("replaces the tail when the next track's uri changed", () => {
    // Given a window whose next entry still streams from the network
    const window = makeWindow(['a', 'b', 'c'], 1);
    const streamingWindow: PlaylistWindow = {
      ...window,
      entries: [...window.entries.slice(0, 2), { track: makeTrack('c'), uri: makeTrack('c').uri }],
    };

    // When the next track resolves to its cached file
    const change = reconcileUpcoming(streamingWindow, makeTrack('c'), resolveUri);

    // Then the tail switches to the cached uri
    expect(change).toEqual({ kind: 'replace', uris: ['file:///cache/c.mp3'], window });
  });

  it('removes the tail when there is no next track', () => {
    // Given a window with an upcoming entry
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When the queue no longer has a next track
    const change = reconcileUpcoming(window, null, resolveUri);

    // Then the tail is dropped
    expect(change).toEqual({ kind: 'replace', uris: [], window: makeWindow(['a', 'b'], 1) });
  });

  it('returns unchanged when there is no tail and no next track', () => {
    // Given a window that ends at its current entry
    const window = makeWindow(['a', 'b'], 1);

    // When the queue has no next track
    const change = reconcileUpcoming(window, null, resolveUri);

    // Then nothing changes
    expect(change).toEqual({ kind: 'unchanged' });
  });
});

describe('hasLongHistory', () => {
  it('returns true only past MAX_WINDOW_HISTORY entries of history', () => {
    // Given windows whose current entry sits at and just past the history limit
    const atLimit: PlaylistWindow = { entries: [], currentIndex: MAX_WINDOW_HISTORY };
    const pastLimit: PlaylistWindow = { entries: [], currentIndex: MAX_WINDOW_HISTORY + 1 };

    // When their history length is checked
    const results = [hasLongHistory(atLimit), hasLongHistory(pastLimit)];

    // Then only the window past the limit needs a trim
    expect(MAX_WINDOW_HISTORY).toBe(20);
    expect(results).toEqual([false, true]);
  });
});

describe('isAtWindowEnd', () => {
  it('returns true only at the last entry with a matching native index', () => {
    // Given a window on its last entry and one with an upcoming entry
    const atEnd = makeWindow(['a', 'b'], 1);
    const beforeEnd = makeWindow(['a', 'b', 'c'], 1);

    // When the window end is checked against native indexes
    const results = [isAtWindowEnd(atEnd, 1), isAtWindowEnd(atEnd, 0), isAtWindowEnd(beforeEnd, 1)];

    // Then only the matching last entry counts as the end
    expect(results).toEqual([true, false, false]);
  });
});
