import { afterAll, beforeEach, describe, expect, it } from 'bun:test';
import { act } from '@testing-library/react';
import { PlayerProvider } from '@/features/player/player-provider';
import { makeQueue } from '@/features/player/test-helpers';
import {
  type FakeAudioPlaylist,
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import { renderHookAct } from '@/lib/react.test-support';
import type { Track } from '@/shared/types/track';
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

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

function lockScreenCalls(): readonly (readonly unknown[])[] {
  return fake.calls
    .filter((call) => call.method === 'setActiveForLockScreen')
    .map((call) => call.arguments);
}

describe('player lock screen', () => {
  it('activates the lock screen with next/prev and no seek options', async () => {
    // Given a queue of tracks
    const tracks = makeQueue(['first', 'second']);
    const { result } = await renderHookAct(() => usePlayer(tracks, 'local'), {
      wrapper: PlayerProvider,
    });

    // When the first track starts playing
    act(() => result.current.toggleTrack(tracks[0] as Track));

    // Then the lock screen shows prev/next controls only
    expect(lockScreenCalls()).toEqual([
      [true, { title: 'first' }, { showNextTrack: true, showPreviousTrack: true }],
    ]);
  });

  it('does not re-activate when an in-app skip fits the cached timeline', async () => {
    // Given the second of four tracks playing, so the window already holds the whole queue
    const tracks = makeQueue(['first', 'second', 'third', 'fourth']);
    const { result } = await renderHookAct(() => usePlayer(tracks, 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(tracks[1] as Track));

    // When the in-app Next button is pressed
    act(() => result.current.playNext());

    // Then the metadata updates without activating the lock screen again
    expect(lockScreenCalls()).toHaveLength(1);
    expect(fake.calls.filter((call) => call.method === 'updateLockScreenMetadata')).toEqual([
      { method: 'updateLockScreenMetadata', arguments: [{ title: 'third' }] },
    ]);
  });

  it('re-activates when tracks join a single-track source after its first play', async () => {
    // Given the only track of a source playing, so the first session cached a one-item timeline
    const solo = makeTrack('solo');
    const { result, rerender } = await renderHookAct(({ tracks }) => usePlayer(tracks, 'local'), {
      wrapper: PlayerProvider,
      initialProps: { tracks: [solo] },
    });
    act(() => result.current.toggleTrack(solo));

    // When the source re-registers with a second track, filling the native window
    rerender({ tracks: [solo, makeTrack('other')] });

    // Then the media session is rebuilt so its controller can see the larger timeline
    expect(lockScreenCalls().at(-1)).toEqual([
      true,
      { title: 'solo' },
      { showNextTrack: true, showPreviousTrack: true },
    ]);
    expect(fake.lockScreenSession()?.timelineCount).toBe(fake.sources.length);
  });

  it('refreshes the session position without a rebuild when native advances during playback', async () => {
    // Given the first of three tracks playing
    spies.useAudioPlaylistStatus.mockImplementation(() =>
      makeAudioPlaylistStatus({ playing: true }),
    );
    const tracks = makeQueue(['first', 'second', 'third']);
    const { result } = await renderHookAct(() => usePlayer(tracks, 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(tracks[0] as Track));
    fake.calls.length = 0;

    // When native auto-advances to the second track
    act(() => fake.moveNatively(1));

    // Then the new metadata shows and playback is toggled on the same session
    expect(fake.calls.map((call) => call.method)).toEqual([
      'updateLockScreenMetadata',
      'pause',
      'play',
    ]);
    expect(fake.sessionBuildCount()).toBe(1);
  });

  it('sends the artist for a track that has one', async () => {
    // Given a track with an artist
    const track: Track = { ...makeTrack('song'), artist: 'Band' };
    const { result } = await renderHookAct(() => usePlayer([track], 'local'), {
      wrapper: PlayerProvider,
    });

    // When it starts playing
    act(() => result.current.toggleTrack(track));

    // Then the lock screen receives the artist
    expect(lockScreenCalls()[0]?.[1]).toEqual({ title: 'song', artist: 'Band' });
  });

  it('omits the artist for a track without one', async () => {
    // Given a track without an artist
    const track = makeTrack('song');
    const { result } = await renderHookAct(() => usePlayer([track], 'local'), {
      wrapper: PlayerProvider,
    });

    // When it starts playing
    act(() => result.current.toggleTrack(track));

    // Then no artist placeholder is sent
    expect(lockScreenCalls()[0]?.[1]).toEqual({ title: 'song' });
  });

  it('updates the queue tracks when a source re-registers with a changed artist', async () => {
    // Given a source registered with a track whose artist later changes
    const track: Track = { ...makeTrack('song'), artist: 'Old Band' };
    const renamed: Track = { ...track, artist: 'New Band' };
    const { result, rerender } = await renderHookAct(({ tracks }) => usePlayer(tracks, 'local'), {
      wrapper: PlayerProvider,
      initialProps: { tracks: [track] },
    });
    act(() => result.current.toggleTrack(track));

    // When the source re-registers with the new artist
    rerender({ tracks: [renamed] });

    // Then the queue carries the new artist
    expect(result.current.queueTracks[0]?.artist).toBe('New Band');
  });

  it('unloads and deactivates on a source change, and re-activates on the next play', async () => {
    // Given a track playing from the local source
    const track = makeTrack('song');
    const { result, rerender } = await renderHookAct(
      ({ source }: { source: string }) => usePlayer([track], source),
      { initialProps: { source: 'local' }, wrapper: PlayerProvider },
    );
    act(() => result.current.toggleTrack(track));

    // When the source changes, a stale native event arrives, and a track plays again
    rerender({ source: 'jellyfin' });
    act(() => fake.moveNatively(0));
    const currentAfterSourceChange = result.current.currentTrack;
    act(() => result.current.toggleTrack(track));

    // Then the playlist was emptied, the lock screen deactivated, then activated afresh
    expect(currentAfterSourceChange).toBeNull();
    expect(lockScreenCalls().map((callArguments) => callArguments[0])).toEqual([true, false, true]);
  });
});
