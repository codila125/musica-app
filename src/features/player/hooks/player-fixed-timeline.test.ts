import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, waitFor } from '@testing-library/react';
import { MAX_WINDOW_SIZE } from '@/features/player/playlist-window.service';
import * as shuffleModule from '@/shared/utils/shuffle';
import {
  type RenderedPlayer,
  renderPlayer,
  setupPlayerWindowHarness,
} from './player-window.test-support';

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

async function cycleModeTo(player: RenderedPlayer, mode: 'normal' | 'shuffle' | 'repeat') {
  act(() => player.result.current.cyclePlaybackMode());
  await waitFor(() => expect(player.result.current.playbackMode).toBe(mode));
}

/** Moves native forward `count` times from its live index, as remote Next or auto-advance does. */
function moveForward(count: number): void {
  for (let move = 0; move < count; move += 1) {
    act(() => harness.fake.moveNatively(harness.fake.playlist.currentIndex + 1));
  }
}

describe('player fixed native timeline', () => {
  it('fills the native timeline with following rounds when the queue is short', async () => {
    // Given a two-track source
    const { result, track } = await renderPlayer(['a', 'b']);

    // When its first track starts playing
    act(() => result.current.toggleTrack(track('a')));

    // Then native holds a full window that alternates through the following rounds
    expect(harness.fake.sources).toHaveLength(MAX_WINDOW_SIZE);
    expect(harness.fake.sources.slice(0, 4)).toEqual([
      'file:///a.mp3',
      'file:///b.mp3',
      'file:///a.mp3',
      'file:///b.mp3',
    ]);
  });

  it('keeps one media session through round-boundary Nexts on a two-track queue', async () => {
    // Given the first of two tracks playing
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));

    // When remote Next moves native forward six times, crossing several round boundaries
    moveForward(6);

    // Then playback alternates on the session built for the first play
    expect(result.current.currentTrack?.id).toBe('a');
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });

  it('keeps one media session through round-boundary Nexts on a shuffled five-track queue', async () => {
    // Given shuffle mode, which orders [a..e] as [e, d, c, b, a], with e playing
    const player = await renderPlayer(['a', 'b', 'c', 'd', 'e']);
    await cycleModeTo(player, 'shuffle');
    act(() => player.result.current.toggleTrack(player.track('e')));

    // When remote Next moves native forward eight times, into the second round
    moveForward(8);

    // Then the second round [a, e, d, c, b] is followed on the first session
    expect(player.result.current.currentTrack?.id).toBe('b');
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });

  it('keeps one media session through shuffle and repeat toggles followed by Nexts', async () => {
    // Given the third of five tracks playing
    const player = await renderPlayer(['a', 'b', 'c', 'd', 'e']);
    act(() => player.result.current.toggleTrack(player.track('c')));

    // When shuffle, then repeat, then normal mode are selected, and native moves forward three times
    await cycleModeTo(player, 'shuffle');
    await cycleModeTo(player, 'repeat');
    await cycleModeTo(player, 'normal');
    moveForward(3);

    // Then every change and move kept the first session
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });

  it('keeps one media session through in-app Next and Previous with shuffle on', async () => {
    // Given shuffle mode with the first shuffled track of five playing
    const player = await renderPlayer(['a', 'b', 'c', 'd', 'e']);
    await cycleModeTo(player, 'shuffle');
    act(() => player.result.current.toggleTrack(player.track('e')));

    // When in-app Next is pressed six times, into the second round, then Previous twice
    for (let press = 0; press < 6; press += 1) act(() => player.result.current.playNext());
    act(() => player.result.current.playPrevious());
    act(() => player.result.current.playPrevious());

    // Then each in-app skip loaded into the first session
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });

  it('keeps one media session through ten rapid native moves on a three-track queue', async () => {
    // Given the first of three tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('a')));

    // When native moves forward ten times in a row
    moveForward(10);

    // Then every move is followed on the first session
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });

  it('reloads the current track on an unexpected native index without rebuilding the session', async () => {
    // Given the second of three tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('b')));

    // When native reports an index outside the loaded window
    act(() => harness.fake.moveNatively(MAX_WINDOW_SIZE + 4));

    // Then the current track is reloaded into the first session
    expect(harness.fake.sources[harness.fake.playlist.currentIndex]).toBe('file:///b.mp3');
    expect(harness.fake.sessionBuildCount()).toBe(1);
  });
});
