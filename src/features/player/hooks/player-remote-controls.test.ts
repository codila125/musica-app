import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import {
  type FakeAudioPlaylist,
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import type { Track } from '@/shared/types/track';
import * as shuffleModule from '@/shared/utils/shuffle';
import type { PlaybackMode } from '../player.service';
import { PlayerProvider } from '../player-provider';
import { makeQueue } from '../test-helpers';
import { usePlayer } from './use-player';

mock.module('../playback-preferences.store', () => ({
  loadPlaybackMode: async (): Promise<PlaybackMode> => 'normal',
  savePlaybackMode: async (): Promise<void> => {},
}));

let fake: FakeAudioPlaylist = makeFakeAudioPlaylist();
const spies = spyOnAudioPlaylist();
const shuffleSpy = spyOn(shuffleModule, 'shuffle');

beforeEach(() => {
  fake = makeFakeAudioPlaylist();
  spies.useAudioPlaylist.mockImplementation(() => fake.playlist);
  spies.useAudioPlaylistStatus.mockImplementation(() => makeAudioPlaylistStatus());
  spies.setAudioModeAsync.mockResolvedValue(undefined);
  // Reversing pins the shuffled order so shuffle-mode expectations are fixed.
  shuffleSpy.mockImplementation(<T>(items: readonly T[]): readonly T[] => [...items].reverse());
});

afterEach(() => {
  shuffleSpy.mockClear();
});

afterAll(() => {
  spies.restore();
  shuffleSpy.mockRestore();
});

async function renderPlayer(ids: readonly string[]) {
  const tracks = makeQueue(ids);
  const view = renderHook(() => usePlayer(tracks, 'local'), { wrapper: PlayerProvider });
  await waitFor(() => expect(view.result.current.playbackMode).toBe('normal'));
  return {
    ...view,
    track: (id: string): Track => tracks.find((track) => track.id === id) as Track,
  };
}

function callMethods(): readonly string[] {
  return fake.calls.map((call) => call.method);
}

describe('player remote controls', () => {
  it('loads [previous, current, next] and selects the current track', async () => {
    // Given three tracks
    const { result, track } = await renderPlayer(['a', 'b', 'c']);

    // When the middle track starts playing
    act(() => result.current.toggleTrack(track('b')));

    // Then native holds its neighbours with the middle one selected
    expect(fake.sources).toEqual(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3']);
    expect(fake.playlist.currentIndex).toBe(1);
  });

  it('makes the next track current on a native forward move without reloading', async () => {
    // Given the first of two tracks playing
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    fake.calls.length = 0;

    // When the lock screen Next moves native forward
    act(() => fake.moveNatively(1));

    // Then the next track is current and only the metadata is updated
    expect(result.current.currentTrack?.id).toBe('b');
    expect(fake.calls).toEqual([
      { method: 'updateLockScreenMetadata', arguments: [{ title: 'b' }] },
    ]);
  });

  it('follows the shuffled order on a forward move in shuffle mode', async () => {
    // Given shuffle mode, which orders [a, b, c] as [c, b, a], with c playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    act(() => result.current.toggleTrack(track('c')));

    // When native moves forward
    act(() => fake.moveNatively(1));

    // Then the shuffled next track is current
    expect(result.current.currentTrack?.id).toBe('b');
  });

  it('continues into the new round on a forward move from the last track', async () => {
    // Given the last of two tracks playing
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('b')));

    // When native moves forward onto the new round
    act(() => fake.moveNatively(2));

    // Then the new round's first track is current
    expect(result.current.currentTrack?.id).toBe('a');
    expect(callMethods()).not.toContain('remove');
  });

  it('adopts a backward move onto the expected previous track', async () => {
    // Given the middle of three tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('b')));
    fake.calls.length = 0;

    // When the lock screen Previous moves native back
    act(() => fake.moveNatively(0));

    // Then the previous track is current without a reload
    expect(result.current.currentTrack?.id).toBe('a');
    expect(callMethods()).toEqual(['updateLockScreenMetadata']);
  });

  it('reloads the in-app previous track on a backward move onto stale history', async () => {
    // Given b playing after a, then shuffle reorders the queue to [c, b, a]
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('b')));
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    fake.calls.length = 0;

    // When native moves back onto the stale history entry a
    act(() => fake.moveNatively(0));

    // Then the in-app previous track c is loaded and played
    expect(result.current.currentTrack?.id).toBe('c');
    expect(callMethods()).toContain('clear');
    expect(callMethods().at(-1)).toBe('play');
  });

  it('reloads and plays the current track on a backward move with no in-app previous', async () => {
    // Given b reached natively from a, then shuffle orders the queue as [b, a]
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    act(() => fake.moveNatively(1));
    act(() => result.current.cyclePlaybackMode());
    await waitFor(() => expect(result.current.playbackMode).toBe('shuffle'));
    fake.calls.length = 0;

    // When native moves back onto a
    act(() => fake.moveNatively(0));

    // Then b is reloaded and keeps playing
    expect(result.current.currentTrack?.id).toBe('b');
    expect(fake.sources[fake.playlist.currentIndex]).toBe('file:///b.mp3');
    expect(callMethods().at(-1)).toBe('play');
  });

  it('ignores echoes of its own load', async () => {
    // Given the middle of three tracks playing
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('b')));
    fake.calls.length = 0;

    // When native reports a track change at the index JS selected
    act(() => fake.moveNatively(1));

    // Then nothing is reloaded or updated
    expect(result.current.currentTrack?.id).toBe('b');
    expect(fake.calls).toEqual([]);
  });

  it('warns and reloads the current track on an unexpected index', async () => {
    // Given the first of two tracks playing
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    fake.calls.length = 0;
    const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});

    // When native reports an index outside the window
    act(() => fake.moveNatively(5));

    // Then the mismatch is reported and the current track reloads and plays
    expect(warnSpy).toHaveBeenCalledWith('Unexpected native playlist index', {
      nativeIndex: 5,
      windowLength: 2,
    });
    expect(result.current.currentTrack?.id).toBe('a');
    expect(callMethods()[0]).toBe('clear');
    expect(callMethods().at(-1)).toBe('play');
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
    const queuedNext = fake.sources[2];

    // When in-app Next starts the new round
    act(() => result.current.playNext());

    // Then it plays the track the native window had queued
    expect(queuedNext).toBe('file:///b.mp3');
    expect(result.current.currentTrack?.id).toBe('b');
  });
});
