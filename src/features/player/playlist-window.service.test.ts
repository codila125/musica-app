import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';
import {
  buildPlaylistWindow,
  hasLongHistory,
  isAtWindowEnd,
  MAX_LOADED_HISTORY,
  MAX_WINDOW_HISTORY,
  MAX_WINDOW_SIZE,
  type PlaylistWindow,
  reconcileUpcoming,
  resolveNativeMove,
  type TrackNeighbours,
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

function makeTracks(ids: readonly string[]): readonly Track[] {
  return ids.map(makeTrack);
}

function around(before: readonly string[], after: readonly string[]): TrackNeighbours {
  return { before: makeTracks(before), after: makeTracks(after) };
}

function letters(count: number): readonly string[] {
  return Array.from({ length: count }, (_, index) => `t${index}`);
}

function windowTrackIds(window: PlaylistWindow): readonly string[] {
  return window.entries.map((entry) => entry.track.id);
}

describe('buildPlaylistWindow', () => {
  it('loads the history, the current track and every upcoming track in order', () => {
    // Given a track with one track before it and two after it
    const neighbours = around(['a'], ['c', 'd']);

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('b'), neighbours, resolveUri);

    // Then native gets the whole stretch with the current track after its history
    expect(windowTrackIds(window)).toEqual(['a', 'b', 'c', 'd']);
    expect(window.currentIndex).toBe(1);
  });

  it('starts at index 0 when nothing precedes the current track', () => {
    // Given the first track of a queue
    const neighbours = around([], ['b']);

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('a'), neighbours, resolveUri);

    // Then the current track is first
    expect(windowTrackIds(window)).toEqual(['a', 'b']);
    expect(window.currentIndex).toBe(0);
  });

  it('keeps only the nearest MAX_LOADED_HISTORY tracks of history', () => {
    // Given more history than the window loads
    const history = letters(MAX_LOADED_HISTORY + 2);
    const neighbours = around(history, []);

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('now'), neighbours, resolveUri);

    // Then only the tracks closest to the current one are loaded
    expect(windowTrackIds(window)).toEqual([...history.slice(2), 'now']);
    expect(window.currentIndex).toBe(MAX_LOADED_HISTORY);
  });

  it('fills MAX_WINDOW_SIZE entries with upcoming tracks when there is no history', () => {
    // Given more upcoming tracks than the window holds
    const upcoming = letters(MAX_WINDOW_SIZE + 3);
    const neighbours = around([], upcoming);

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('now'), neighbours, resolveUri);

    // Then the stretch ends at the window size
    expect(windowTrackIds(window)).toEqual(['now', ...upcoming.slice(0, MAX_WINDOW_SIZE - 1)]);
  });

  it('keeps MAX_WINDOW_SIZE entries when history is loaded too', () => {
    // Given more history and upcoming tracks than the window holds
    const neighbours = around(letters(MAX_LOADED_HISTORY + 2), letters(MAX_WINDOW_SIZE));

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('now'), neighbours, resolveUri);

    // Then every full load has the same size, so none outgrows the session's first timeline
    expect(window.entries).toHaveLength(MAX_WINDOW_SIZE);
  });

  it('resolves each uri once through resolveUri', () => {
    // Given a uri resolver that counts its calls
    const resolved: string[] = [];
    const countingResolve = (track: Track): string => {
      resolved.push(track.id);
      return resolveUri(track);
    };

    // When the window is built
    const window = buildPlaylistWindow(makeTrack('b'), around(['a'], ['c']), countingResolve);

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
    const move = resolveNativeMove(window, 1, around(['a'], ['c']));

    // Then nothing needs doing
    expect(move).toEqual({ kind: 'unchanged' });
  });

  it('adopts a forward move onto the expected next track', () => {
    // Given a window whose next entry is the expected next track
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When native moves forward
    const move = resolveNativeMove(window, 2, around(['a'], ['c']));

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
    const move = resolveNativeMove(window, 0, around(['a'], ['c']));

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
    const move = resolveNativeMove(window, 0, around(['z'], ['c']));

    // Then JS must load the expected previous track
    expect(move).toEqual({ kind: 'correct', step: -1, track: makeTrack('z') });
  });

  it('corrects with null when no previous track is expected', () => {
    // Given native history while the queue has no previous track
    const window = makeWindow(['a', 'b'], 1);

    // When native moves back
    const move = resolveNativeMove(window, 0, around([], []));

    // Then JS must reload its own current track
    expect(move).toEqual({ kind: 'correct', step: -1, track: null });
  });

  it('reports unexpected for an out-of-range index', () => {
    // Given a two-entry window on its last entry
    const window = makeWindow(['a', 'b'], 1);

    // When native reports an index past the end
    const move = resolveNativeMove(window, 2, around(['a'], []));

    // Then the index is flagged as unexpected
    expect(move).toEqual({ kind: 'unexpected', nativeIndex: 2 });
  });

  it('reports unexpected for a jump larger than one step', () => {
    // Given a window on its first entry
    const window = makeWindow(['a', 'b', 'c'], 0);

    // When native jumps two entries ahead
    const move = resolveNativeMove(window, 2, around([], ['b']));

    // Then the jump is flagged as unexpected
    expect(move).toEqual({ kind: 'unexpected', nativeIndex: 2 });
  });
});

describe('reconcileUpcoming', () => {
  it('returns unchanged when a full window holds the start of the upcoming tracks', () => {
    // Given a full window whose tail is the start of a longer upcoming order
    const ids = letters(MAX_WINDOW_SIZE + 2);
    const window = makeWindow(ids.slice(0, MAX_WINDOW_SIZE), 1);

    // When the upcoming entries are reconciled after a native move
    const change = reconcileUpcoming(window, makeTracks(ids.slice(2)), resolveUri);

    // Then the native tail is left alone, so the native timeline does not grow
    expect(change).toEqual({ kind: 'unchanged' });
  });

  it('fills a short tail up to the window size when tracks are appended behind it', () => {
    // Given a two-entry native tail that still matches the start of the upcoming order
    const window = makeWindow(['a', 'b', 'c', 'd'], 1);

    // When a track is appended to the queue
    const change = reconcileUpcoming(window, makeTracks(['c', 'd', 'e']), resolveUri);

    // Then the tail takes the new track now, so no later native move has to grow it
    expect(change).toEqual({
      kind: 'replace',
      uris: ['file:///cache/c.mp3', 'file:///cache/d.mp3', 'file:///cache/e.mp3'],
      window: makeWindow(['a', 'b', 'c', 'd', 'e'], 1),
    });
  });

  it('fills the tail up to the window size when the upcoming order changed', () => {
    // Given a two-entry native tail
    const window = makeWindow(['a', 'b', 'c', 'd'], 1);

    // When a track is queued to play next
    const change = reconcileUpcoming(window, makeTracks(['x', 'c', 'd']), resolveUri);

    // Then the tail holds every upcoming track now, so no later native move has to grow it
    expect(change).toEqual({
      kind: 'replace',
      uris: ['file:///cache/x.mp3', 'file:///cache/c.mp3', 'file:///cache/d.mp3'],
      window: makeWindow(['a', 'b', 'x', 'c', 'd'], 1),
    });
  });

  it("replaces the tail when an upcoming track's uri changed", () => {
    // Given a window whose next entry still streams from the network
    const window = makeWindow(['a', 'b', 'c'], 1);
    const streamingWindow: PlaylistWindow = {
      ...window,
      entries: [...window.entries.slice(0, 2), { track: makeTrack('c'), uri: makeTrack('c').uri }],
    };

    // When the next track resolves to its cached file
    const change = reconcileUpcoming(streamingWindow, makeTracks(['c']), resolveUri);

    // Then the tail switches to the cached uri
    expect(change).toEqual({ kind: 'replace', uris: ['file:///cache/c.mp3'], window });
  });

  it('keeps the tail length when only an upcoming uri changed in a full window', () => {
    // Given a full window whose next entry still streams, with more tracks queued behind the window
    const ids = letters(MAX_WINDOW_SIZE + 1);
    const window = makeWindow(ids.slice(0, MAX_WINDOW_SIZE), 1);
    const [, , next] = window.entries;
    const streamingWindow: PlaylistWindow = {
      ...window,
      entries: window.entries.map((entry) =>
        entry === next ? { ...entry, uri: entry.track.uri } : entry,
      ),
    };

    // When the next track resolves to its cached file
    const change = reconcileUpcoming(streamingWindow, makeTracks(ids.slice(2)), resolveUri);

    // Then only the uri is swapped, so a background cache change never grows the timeline
    expect(change).toEqual({
      kind: 'replace',
      uris: window.entries.slice(2).map((entry) => entry.uri),
      window,
    });
  });

  it('shortens the tail when fewer tracks follow', () => {
    // Given a two-entry native tail
    const window = makeWindow(['a', 'b', 'c', 'd'], 1);

    // When the last upcoming track is removed from the queue
    const change = reconcileUpcoming(window, makeTracks(['c']), resolveUri);

    // Then the tail drops it
    expect(change).toEqual({
      kind: 'replace',
      uris: ['file:///cache/c.mp3'],
      window: makeWindow(['a', 'b', 'c'], 1),
    });
  });

  it('removes the tail when nothing follows', () => {
    // Given a window with an upcoming entry
    const window = makeWindow(['a', 'b', 'c'], 1);

    // When the queue no longer has a next track
    const change = reconcileUpcoming(window, [], resolveUri);

    // Then the tail is dropped
    expect(change).toEqual({ kind: 'replace', uris: [], window: makeWindow(['a', 'b'], 1) });
  });

  it('refills an empty tail up to MAX_WINDOW_SIZE entries', () => {
    // Given a window that ends at its current entry
    const window = makeWindow(['a', 'b'], 1);
    const upcoming = letters(MAX_WINDOW_SIZE);

    // When tracks follow the current one (a new round)
    const change = reconcileUpcoming(window, makeTracks(upcoming), resolveUri);

    // Then the tail is refilled until the window is full
    const refill = upcoming.slice(0, MAX_WINDOW_SIZE - 2);
    expect(change).toEqual({
      kind: 'replace',
      uris: refill.map((id) => resolveUri(makeTrack(id))),
      window: makeWindow(['a', 'b', ...refill], 1),
    });
  });

  it('leaves an empty tail empty once the window is past its size', () => {
    // Given a window longer than MAX_WINDOW_SIZE that ends at its current entry
    const window = makeWindow(letters(MAX_WINDOW_SIZE + 1), MAX_WINDOW_SIZE);

    // When more tracks follow
    const change = reconcileUpcoming(window, makeTracks(['next', 'later']), resolveUri);

    // Then the window does not grow, and the finish at its end is JS's to advance
    expect(change).toEqual({ kind: 'unchanged' });
  });

  it('returns unchanged when there is no tail and nothing follows', () => {
    // Given a window that ends at its current entry
    const window = makeWindow(['a', 'b'], 1);

    // When the queue has no next track
    const change = reconcileUpcoming(window, [], resolveUri);

    // Then nothing changes
    expect(change).toEqual({ kind: 'unchanged' });
  });
});

describe('window caps', () => {
  it('trims history before a loaded window runs out of upcoming tracks', () => {
    // Given the caps a full load uses

    // When native moves forward from a load with full history until the history trim
    const movesBeforeTrim = MAX_WINDOW_HISTORY + 1 - MAX_LOADED_HISTORY;
    const loadedUpcoming = MAX_WINDOW_SIZE - 1 - MAX_LOADED_HISTORY;

    // Then the loaded tail still has entries, so steady playback never grows the timeline
    expect(loadedUpcoming).toBeGreaterThan(movesBeforeTrim);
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
