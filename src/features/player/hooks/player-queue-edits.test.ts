import { afterAll, beforeEach, describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import type { PlaybackMode } from '@/features/player/player.service';
import { PlayerProvider } from '@/features/player/player-provider';
import {
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import type { Track } from '@/shared/types/track';

await mockModuleForFile('@/features/player/playback-preferences.store', () => ({
  loadPlaybackMode: async (): Promise<PlaybackMode> => 'normal',
  savePlaybackMode: async (): Promise<void> => {},
}));

const spies = spyOnAudioPlaylist();
const { usePlayer } = await import('./use-player');

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

beforeEach(() => {
  const fake = makeFakeAudioPlaylist();
  spies.setAudioModeAsync.mockClear().mockResolvedValue(undefined);
  spies.useAudioPlaylist.mockClear().mockImplementation(() => fake.playlist);
  spies.useAudioPlaylistStatus.mockClear().mockImplementation(() => makeAudioPlaylistStatus());
});

afterAll(() => {
  spies.restore();
});

describe('player queue edits', () => {
  it('moves a selected track to the front of the upcoming queue', () => {
    // Given the first of three tracks playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const third = makeTrack('third');
    const { result } = renderHook(() => usePlayer([first, second, third], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the third track is marked to play next
    act(() => result.current.playTrackNext(third));

    // Then it becomes the next track in the shared playback queue
    expect(result.current.queueTracks.map((track) => track.id)).toEqual([
      'first',
      'third',
      'second',
    ]);
    act(() => result.current.playNext());
    expect(result.current.currentTrack?.id).toBe('third');
  });

  it('removes a selected upcoming track from the playback queue', () => {
    // Given the first of three tracks playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const third = makeTrack('third');
    const { result } = renderHook(() => usePlayer([first, second, third], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the second track is removed from Up Next
    act(() => result.current.removeQueueTrack(second));

    // Then it leaves the queue and the next track remains playable
    expect(result.current.queueTracks.map((track) => track.id)).toEqual(['first', 'third']);
    act(() => result.current.playNext());
    expect(result.current.currentTrack?.id).toBe('third');
  });

  it('reorders upcoming tracks in the shared playback queue', () => {
    // Given the first of three tracks playing
    const first = makeTrack('first');
    const second = makeTrack('second');
    const third = makeTrack('third');
    const { result } = renderHook(() => usePlayer([first, second, third], 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(first));

    // When the third track is moved to the start of Up Next
    act(() => result.current.reorderQueueTrack(third, 0));

    // Then it becomes the next playable track
    expect(result.current.queueTracks.map((track) => track.id)).toEqual([
      'first',
      'third',
      'second',
    ]);
    act(() => result.current.playNext());
    expect(result.current.currentTrack?.id).toBe('third');
  });
});
