import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, waitFor } from '@testing-library/react';

import * as shuffleModule from '@/shared/utils/shuffle';
import { renderPlayer, setupPlayerWindowHarness } from './player-window.test-support';

const harness = setupPlayerWindowHarness();
const shuffleSpy = spyOn(shuffleModule, 'shuffle');

beforeEach(() => {
  // Reversing pins the shuffled order so shuffle-mode expectations are fixed.
  shuffleSpy.mockImplementation(<T>(items: readonly T[]): readonly T[] => [...items].reverse());
});

afterEach(() => {
  shuffleSpy.mockClear();
});

afterAll(() => {
  shuffleSpy.mockRestore();
});

describe('player remote controls', () => {
  it('loads [previous, current, next] and selects the current track', async () => {
    // Given three tracks
    const { result, track } = await renderPlayer(['a', 'b', 'c']);

    // When the middle track starts playing
    act(() => result.current.toggleTrack(track('b')));

    // Then native holds its neighbours with the middle one selected
    expect(harness.fake.sources).toEqual(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3']);
    expect(harness.fake.playlist.currentIndex).toBe(1);
  });

  it('makes the next track current on a native forward move without reloading', async () => {
    // Given the first of two tracks playing
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    harness.fake.calls.length = 0;

    // When the lock screen Next moves native forward
    act(() => harness.fake.moveNatively(1));

    // Then the next track is current, its metadata is shown and nothing is reloaded
    expect(result.current.currentTrack?.id).toBe('b');
    expect(harness.fake.calls[0]).toEqual({
      method: 'updateLockScreenMetadata',
      arguments: [{ title: 'b' }],
    });
    expect(harness.callMethods()).not.toContain('clear');
  });

  it('keeps the media session timeline valid across consecutive native moves', async () => {
    // Given the first of two tracks playing, with two native items queued
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));

    // When native advances to the second track, then into the new round
    act(() => harness.fake.moveNatively(1));
    act(() => harness.fake.moveNatively(2));

    // Then the session was rebuilt in step with the native timeline and the new round is current
    expect(result.current.currentTrack?.id).toBe('a');
    expect(harness.fake.lockScreenSession()?.timelineCount).toBe(harness.fake.sources.length);
    expect(
      harness.fake.calls.filter((call) => call.method === 'setActiveForLockScreen'),
    ).toContainEqual({
      method: 'setActiveForLockScreen',
      arguments: [true, { title: 'b' }, { showNextTrack: true, showPreviousTrack: true }],
    });
  });

  it('keeps one media session across consecutive remote Nexts', async () => {
    // Given the first of eight tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    act(() => result.current.toggleTrack(track('a')));

    // When the lock screen Next moves native forward five times
    for (const index of [1, 2, 3, 4, 5]) act(() => harness.fake.moveNatively(index));

    // Then each move is followed on the session built for the first play
    expect(result.current.currentTrack?.id).toBe('f');
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });

  it('keeps one media session across consecutive remote Previous moves', async () => {
    // Given the sixth of eight tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    act(() => result.current.toggleTrack(track('f')));

    // When the lock screen Previous moves native back three times
    for (const index of [4, 3, 2]) act(() => harness.fake.moveNatively(index));

    // Then each move is followed on the session built for the first play
    expect(result.current.currentTrack?.id).toBe('c');
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });

  it('keeps one media session through native moves after a mode change lengthens the upcoming order', async () => {
    // Given shuffle mode, which orders [a..f] as [f, e, d, c, b, a], with c playing
    const { result, track } = await renderPlayer(['a', 'b', 'c', 'd', 'e', 'f']);
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    act(() => result.current.toggleTrack(track('c')));

    // When the mode cycles back to normal, then native moves forward twice
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('repeat'));
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('normal'));
    const sourcesAfterModeChange = [...harness.fake.sources];
    const buildsAfterModeChange = harness.fake.sessionBuildCount();
    act(() => harness.fake.moveNatively(4));
    act(() => harness.fake.moveNatively(5));

    // Then every upcoming track was queued at the mode change and neither move rebuilt the session
    expect(sourcesAfterModeChange.slice(4)).toEqual([
      'file:///d.mp3',
      'file:///e.mp3',
      'file:///f.mp3',
    ]);
    expect(result.current.currentTrack?.id).toBe('e');
    expect(harness.fake.sessionBuildCount()).toBe(buildsAfterModeChange);
  });

  it('follows the shuffled order on a forward move in shuffle mode', async () => {
    // Given shuffle mode, which orders [a, b, c] as [c, b, a], with c playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    act(() => result.current.toggleTrack(track('c')));

    // When native moves forward
    act(() => harness.fake.moveNatively(1));

    // Then the shuffled next track is current
    expect(result.current.currentTrack?.id).toBe('b');
  });

  it('continues into the new round on a forward move from the last track', async () => {
    // Given the last of two tracks playing
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('b')));

    // When native moves forward onto the new round
    act(() => harness.fake.moveNatively(2));

    // Then the new round's first track is current
    expect(result.current.currentTrack?.id).toBe('a');
    expect(harness.callMethods()).not.toContain('remove');
  });

  it('adopts a backward move onto the expected previous track', async () => {
    // Given the middle of three tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('b')));
    harness.fake.calls.length = 0;

    // When the lock screen Previous moves native back
    act(() => harness.fake.moveNatively(0));

    // Then the previous track is current without a reload
    expect(result.current.currentTrack?.id).toBe('a');
    expect(harness.callMethods()[0]).toBe('updateLockScreenMetadata');
    expect(harness.callMethods()).not.toContain('clear');
  });

  it('reloads the in-app previous track on a backward move onto stale history', async () => {
    // Given b playing after a, then shuffle reorders the queue to [c, b, a]
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('b')));
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    harness.fake.calls.length = 0;

    // When native moves back onto the stale history entry a
    act(() => harness.fake.moveNatively(0));

    // Then the in-app previous track c is loaded and played
    expect(result.current.currentTrack?.id).toBe('c');
    expect(harness.callMethods()).toContain('clear');
    expect(harness.callMethods().at(-1)).toBe('play');
  });

  it('reloads and plays the current track on a backward move with no in-app previous', async () => {
    // Given b reached natively from a, then shuffle orders the queue as [b, a]
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    act(() => harness.fake.moveNatively(1));
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    harness.fake.calls.length = 0;

    // When native moves back onto a
    act(() => harness.fake.moveNatively(0));

    // Then b is reloaded and keeps playing
    expect(result.current.currentTrack?.id).toBe('b');
    expect(harness.fake.sources[harness.fake.playlist.currentIndex]).toBe('file:///b.mp3');
    expect(harness.callMethods().at(-1)).toBe('play');
  });

  it('ignores echoes of its own load', async () => {
    // Given the middle of three tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('b')));
    harness.fake.calls.length = 0;

    // When native reports a track change at the index JS selected
    act(() => harness.fake.moveNatively(1));

    // Then nothing is reloaded or updated
    expect(result.current.currentTrack?.id).toBe('b');
    expect(harness.fake.calls).toEqual([]);
  });

  it('warns and reloads the current track on an unexpected index', async () => {
    // Given the first of two tracks playing
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    harness.fake.calls.length = 0;
    const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});

    // When native reports an index outside the window
    act(() => harness.fake.moveNatively(5));

    // Then the mismatch is reported and the current track reloads and plays
    expect(warnSpy).toHaveBeenCalledWith('Unexpected native playlist index', {
      nativeIndex: 5,
      windowLength: 2,
    });
    expect(result.current.currentTrack?.id).toBe('a');
    expect(harness.callMethods()[0]).toBe('clear');
    expect(harness.callMethods().at(-1)).toBe('play');
    warnSpy.mockRestore();
  });

  it('plays the queued new-round track when in-app Next starts a new round', async () => {
    // Given the last of three tracks playing, with each round draw ordered differently
    let draws = 0;
    shuffleSpy.mockImplementation(<T>(items: readonly T[]): readonly T[] => {
      draws += 1;
      return draws === 1 ? [...items].reverse() : [...items];
    });
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('c')));
    const queuedNext = harness.fake.sources[harness.fake.playlist.currentIndex + 1];

    // When in-app Next starts the new round
    act(() => result.current.playNext());

    // Then it plays the track the native window had queued
    expect(queuedNext).toBe('file:///b.mp3');
    expect(result.current.currentTrack?.id).toBe('b');
  });

  it('loads [last, new first, new second] when in-app Next starts a new round', async () => {
    // Given the last track playing, with the new round drawn as [b, a]
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('c')));

    // When in-app Next starts the new round
    act(() => result.current.playNext());

    // Then native holds the old last track behind the new current one
    expect(result.current.currentTrack?.id).toBe('b');
    expect(harness.fake.sources).toEqual(['file:///c.mp3', 'file:///b.mp3', 'file:///a.mp3']);
    expect(harness.fake.playlist.currentIndex).toBe(1);
  });

  it('adopts a remote Previous onto the old last track after in-app Next starts a new round', async () => {
    // Given in-app Next moved from the last track c into the new round
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('c')));
    act(() => result.current.playNext());
    harness.fake.calls.length = 0;

    // When the lock screen Previous moves native back
    act(() => harness.fake.moveNatively(0));

    // Then c is current again without a reload
    expect(result.current.currentTrack?.id).toBe('c');
    expect(harness.callMethods()).not.toContain('clear');
  });

  it('follows the re-registered order after a mode change that follows a new round', async () => {
    // Given in-app Next moved from c into the new round [c, b, a]
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('c')));
    act(() => result.current.playNext());

    // When the mode cycles to repeat, re-registering [a, b, c], and in-app Next is pressed
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('repeat'));
    act(() => result.current.playNext());

    // Then the track after b in the shown queue plays
    expect(result.current.queueTracks.map((queued) => queued.id)).toEqual(['a', 'b', 'c']);
    expect(result.current.currentTrack?.id).toBe('c');
  });
});
