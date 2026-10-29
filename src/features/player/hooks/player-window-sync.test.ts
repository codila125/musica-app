import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import * as trackCache from '@/lib/track-cache';
import type { Track } from '@/shared/types/track';
import { PlayerProvider } from '../player-provider';
import * as windowService from '../playlist-window.service';
import { makeQueue } from '../test-helpers';
import { renderPlayer, setupPlayerWindowHarness } from './player-window.test-support';
import { usePlayer } from './use-player';

const harness = setupPlayerWindowHarness();
const { cachedUri, subscribeToTrackCache } = trackCache;
const { reconcileUpcoming } = windowService;
const cachedUriSpy = spyOn(trackCache, 'cachedUri');
const subscribeToTrackCacheSpy = spyOn(trackCache, 'subscribeToTrackCache');
const reconcileUpcomingSpy = spyOn(windowService, 'reconcileUpcoming');

beforeEach(() => {
  cachedUriSpy.mockClear().mockImplementation(cachedUri);
  subscribeToTrackCacheSpy.mockClear().mockImplementation(subscribeToTrackCache);
  reconcileUpcomingSpy.mockClear().mockImplementation(reconcileUpcoming);
});

afterAll(() => {
  cachedUriSpy.mockRestore();
  subscribeToTrackCacheSpy.mockRestore();
  reconcileUpcomingSpy.mockRestore();
});

/** Simulates the next track becoming known too late to queue natively. */
function holdUpcomingEntries(): void {
  reconcileUpcomingSpy.mockReturnValue({ kind: 'unchanged' });
}

function advanceNatively(times: number): void {
  for (let move = 1; move <= times; move += 1) act(() => harness.fake.moveNatively(move));
}

describe('player window sync', () => {
  it('appends the new next track after a native forward move', async () => {
    // Given the first of three tracks playing with only the second queued natively
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('a')));

    // When native moves forward onto the second track
    act(() => harness.fake.moveNatively(1));

    // Then the third track is queued after it
    expect(harness.fake.sources).toEqual(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3']);
    expect(harness.callMethods()).not.toContain('remove');
  });

  it('reorders the native tail in place when a track is marked to play next', async () => {
    // Given the first of three tracks playing with the other two queued natively
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('a')));
    harness.fake.calls.length = 0;

    // When the third track is marked to play next
    act(() => result.current.playTrackNext(track('c')));

    // Then the native tail is swapped at the same length without touching the current item
    expect(harness.fake.sources).toEqual(['file:///a.mp3', 'file:///c.mp3', 'file:///b.mp3']);
    expect(harness.callMethods()).toEqual(['remove', 'remove', 'add', 'add']);
  });

  it('replaces the native tail when the next track is removed from the queue', async () => {
    // Given the first of three tracks playing with the second queued natively
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('a')));

    // When the queued next track is removed from Up Next
    act(() => result.current.removeQueueTrack(track('b')));

    // Then the following track takes its native slot
    expect(harness.fake.sources).toEqual(['file:///a.mp3', 'file:///c.mp3']);
  });

  it('swaps in the cached uri for the next track when its prefetch finishes', async () => {
    // Given a streaming queue whose next track is not cached yet
    let notifyTrackCache: () => void = () => {};
    let cached = new Set<string>();
    cachedUriSpy.mockImplementation((track: Track) =>
      cached.has(track.id) ? `file:///cache/${track.id}.mp3` : null,
    );
    subscribeToTrackCacheSpy.mockImplementation((listener) => {
      notifyTrackCache = listener;
      return () => {};
    });
    const { result, track } = await renderPlayer(['a', 'b'], 'https://music/');
    act(() => result.current.toggleTrack(track('a')));

    // When the next track finishes downloading
    cached = new Set(['b']);
    act(() => notifyTrackCache());

    // Then native plays the next track from the cache
    expect(harness.fake.sources).toEqual(['https://music/a.mp3', 'file:///cache/b.mp3']);
  });

  it('advances exactly once when the last native entry finishes', async () => {
    // Given the last track reached natively before its new round could be queued
    holdUpcomingEntries();
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    act(() => harness.fake.moveNatively(1));
    harness.fake.calls.length = 0;

    // When native reports the finish twice
    harness.finishTrack();
    harness.finishTrack();

    // Then the new round's first track loads once
    expect(result.current.currentTrack?.id).toBe('a');
    expect(harness.callMethods().filter((method) => method === 'clear')).toHaveLength(1);
  });

  it('does nothing on a finish after the native index has moved on', async () => {
    // Given the last native entry playing, then native already moving past it
    holdUpcomingEntries();
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('a')));
    act(() => harness.fake.moveNatively(1));
    harness.fake.playlist.skipTo(2);
    harness.fake.calls.length = 0;

    // When a finish status arrives
    harness.finishTrack();

    // Then JS does not advance a second time
    expect(result.current.currentTrack?.id).toBe('b');
    expect(harness.fake.calls).toEqual([]);
  });

  it('stops at the end of a single-track source', async () => {
    // Given the only track of a source playing
    const { result, track } = await renderPlayer(['solo']);
    act(() => result.current.toggleTrack(track('solo')));
    harness.fake.calls.length = 0;

    // When it finishes
    harness.finishTrack();

    // Then nothing else loads
    expect(result.current.currentTrack?.id).toBe('solo');
    expect(harness.fake.calls).toEqual([]);
  });

  it('advances in the playing source when another source screen is focused', async () => {
    // Given offline playback reached its last native entry, then the online screen took focus
    holdUpcomingEntries();
    const onlineTracks = makeQueue(['online']);
    const offlineTracks = makeQueue(['first', 'second']);
    const { result, rerender } = renderHook(
      ({ isOnlineFocused }: { isOnlineFocused: boolean }) => ({
        online: usePlayer(onlineTracks, 'local', isOnlineFocused),
        offline: usePlayer(offlineTracks, 'offline', !isOnlineFocused),
      }),
      { initialProps: { isOnlineFocused: false }, wrapper: PlayerProvider },
    );
    await waitFor(() => expect(result.current.offline.playbackMode).toBe('normal'));
    act(() => result.current.offline.toggleTrack(offlineTracks[0] as Track));
    act(() => harness.fake.moveNatively(1));
    rerender({ isOnlineFocused: true });

    // When the playing track finishes
    harness.finishTrack();

    // Then playback continues into the offline queue's new round
    expect(result.current.offline.currentTrack?.id).toBe('first');
  });

  it('reloads once to trim a long native history', async () => {
    // Given a long queue playing from its first track
    const ids = Array.from({ length: 25 }, (_, index) => `track-${index}`);
    const { result, track } = await renderPlayer(ids);
    act(() => result.current.toggleTrack(track('track-0')));
    harness.fake.calls.length = 0;

    // When native moves forward past the history limit
    advanceNatively(windowService.MAX_WINDOW_HISTORY + 1);

    // Then one full reload restarts the window around the current track with a short history
    expect(result.current.currentTrack?.id).toBe('track-21');
    expect(harness.callMethods().filter((method) => method === 'clear')).toHaveLength(1);
    expect(harness.fake.sources).toEqual(ids.slice(16).map((id) => `file:///${id}.mp3`));
    expect(harness.fake.playlist.currentIndex).toBe(windowService.MAX_LOADED_HISTORY);
  });

  it('queues tracks appended behind the native tail at once, so later native moves keep one session', async () => {
    // Given c playing from [a..e], with native holding the whole queue
    const initialTracks = makeQueue(['a', 'b', 'c', 'd', 'e']);
    const { result, rerender } = renderHook(({ tracks }) => usePlayer(tracks, 'local'), {
      initialProps: { tracks: initialTracks },
      wrapper: PlayerProvider,
    });
    await waitFor(() => expect(result.current.playbackMode).toBe('normal'));
    act(() => result.current.toggleTrack(initialTracks[2] as Track));

    // When the source re-registers with f appended, then native moves forward twice
    rerender({ tracks: makeQueue(['a', 'b', 'c', 'd', 'e', 'f']) });
    const tailAfterAppend = harness.fake.sources.slice(harness.fake.playlist.currentIndex + 1);
    const buildsAfterAppend = harness.fake.sessionBuildCount();
    act(() => harness.fake.moveNatively(3));
    act(() => harness.fake.moveNatively(4));

    // Then f was queued at the re-registration and neither move rebuilt the session
    expect(tailAfterAppend).toEqual(['file:///d.mp3', 'file:///e.mp3', 'file:///f.mp3']);
    expect(result.current.currentTrack?.id).toBe('e');
    expect(harness.fake.sessionBuildCount()).toBe(buildsAfterAppend);
  });

  it('keeps native and JS on the same track when a queue edit lands before a native move is handled', async () => {
    // Given a playing, then native moving onto b before JS handles the move
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('a')));
    harness.fake.playlist.skipTo(1);

    // When c is marked to play next, then the pending native move is delivered
    act(() => result.current.playTrackNext(track('c')));
    act(() => harness.fake.moveNatively(1));

    // Then the track native plays is the track JS reports as current
    const currentId = result.current.currentTrack?.id;
    expect(harness.fake.sources[harness.fake.playlist.currentIndex]).toBe(
      `file:///${currentId}.mp3`,
    );
  });
});
