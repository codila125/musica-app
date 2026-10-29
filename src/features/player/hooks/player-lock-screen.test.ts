import { afterAll, beforeEach, describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import {
  type FakeAudioPlaylist,
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import type { Track } from '@/shared/types/track';
import { PlayerProvider } from '../player-provider';
import { makeQueue } from '../test-helpers';
import { usePlayer } from './use-player';

let fake: FakeAudioPlaylist = makeFakeAudioPlaylist();
const spies = spyOnAudioPlaylist();

beforeEach(() => {
  fake = makeFakeAudioPlaylist();
  spies.useAudioPlaylist.mockImplementation(() => fake.playlist);
  spies.useAudioPlaylistStatus.mockImplementation(() => makeAudioPlaylistStatus());
  spies.setAudioModeAsync.mockResolvedValue(undefined);
});

afterAll(() => {
  spies.restore();
});

function lockScreenCalls(): readonly (readonly unknown[])[] {
  return fake.calls
    .filter((call) => call.method === 'setActiveForLockScreen')
    .map((call) => call.arguments);
}

describe('player lock screen', () => {
  it('activates the lock screen with next/prev and no seek options', () => {
    // Given a queue of tracks
    const tracks = makeQueue(['first', 'second']);
    const { result } = renderHook(() => usePlayer(tracks, 'local'), { wrapper: PlayerProvider });

    // When the first track starts playing
    act(() => result.current.toggleTrack(tracks[0] as Track));

    // Then the lock screen shows prev/next controls only
    expect(lockScreenCalls()).toEqual([
      [true, { title: 'first' }, { showNextTrack: true, showPreviousTrack: true }],
    ]);
  });

  it('does not re-activate when an in-app skip changes the track', () => {
    // Given the first track playing on the lock screen
    const tracks = makeQueue(['first', 'second']);
    const { result } = renderHook(() => usePlayer(tracks, 'local'), { wrapper: PlayerProvider });
    act(() => result.current.toggleTrack(tracks[0] as Track));

    // When the in-app Next button is pressed
    act(() => result.current.playNext());

    // Then the metadata updates without activating the lock screen again
    expect(lockScreenCalls()).toHaveLength(1);
    expect(fake.calls.filter((call) => call.method === 'updateLockScreenMetadata')).toEqual([
      { method: 'updateLockScreenMetadata', arguments: [{ title: 'second' }] },
    ]);
  });
});
