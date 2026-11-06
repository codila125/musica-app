import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';

import { useAudioPlaylistController } from './audio-playlist';
import {
  type AudioPlaylistStatus,
  type FakeAudioPlaylist,
  makeAudioPlaylistStatus,
  makeFakeAudioPlaylist,
  spyOnAudioPlaylist,
} from './audio-playlist.test-support';

let fake: FakeAudioPlaylist = makeFakeAudioPlaylist();
const spies = spyOnAudioPlaylist();
const useAudioPlaylistSpy = spies.useAudioPlaylist;
const useAudioPlaylistStatusSpy = spies.useAudioPlaylistStatus;
const setAudioModeSpy = spies.setAudioModeAsync;

beforeEach(() => {
  fake = makeFakeAudioPlaylist();
  useAudioPlaylistSpy.mockClear().mockImplementation(() => fake.playlist);
  useAudioPlaylistStatusSpy.mockClear().mockImplementation(() => makeAudioPlaylistStatus());
  setAudioModeSpy.mockClear().mockResolvedValue(undefined);
});

afterAll(() => {
  spies.restore();
});

describe('useAudioPlaylistController', () => {
  it('creates the playlist with a 500ms status interval and no sources', () => {
    // Given no playlist yet

    // When the controller mounts
    renderHook(() => useAudioPlaylistController());

    // Then the playlist is created with only the update interval
    expect(useAudioPlaylistSpy).toHaveBeenCalledWith({ updateInterval: 500 });
  });

  it('configures the audio mode for background playback without mixing', () => {
    // Given no audio mode configured yet

    // When the controller mounts
    renderHook(() => useAudioPlaylistController());

    // Then background, silent-mode, exclusive playback is requested
    expect(setAudioModeSpy).toHaveBeenCalledWith({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    });
  });

  it('warns when the audio mode cannot be configured', async () => {
    // Given the audio session rejects configuration
    const failure = new Error('session unavailable');
    setAudioModeSpy.mockRejectedValue(failure);
    const warnSpy = spyOn(console, 'warn').mockImplementation(() => {});

    // When the controller mounts
    renderHook(() => useAudioPlaylistController());
    await Promise.resolve();

    // Then the failure is reported
    expect(warnSpy).toHaveBeenCalledWith('Failed to configure audio mode', failure);
    warnSpy.mockRestore();
  });

  it('loads by clearing and adding each uri, without skipping or playing at index 0', () => {
    // Given a mounted controller
    const { result } = renderHook(() => useAudioPlaylistController());

    // When two tracks load starting at the first
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3'], 0);

    // Then the native items are replaced and the first stays selected, paused
    expect(fake.calls).toEqual([
      { method: 'clear', arguments: [] },
      { method: 'add', arguments: [{ uri: 'file:///a.mp3' }] },
      { method: 'add', arguments: [{ uri: 'file:///b.mp3' }] },
    ]);
  });

  it('loads and skips to a start index past the first item', () => {
    // Given a mounted controller
    const { result } = renderHook(() => useAudioPlaylistController());

    // When three tracks load starting at the middle one
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3'], 1);

    // Then the middle item is selected after adding
    expect(fake.calls.at(-1)).toEqual({ method: 'skipTo', arguments: [1] });
    expect(result.current.playlist.currentIndex()).toBe(1);
  });

  it('replaces only the items after the current one, removing from the end', () => {
    // Given a window of four items positioned on the second
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(
      ['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3', 'file:///d.mp3'],
      1,
    );
    fake.calls.length = 0;

    // When the upcoming items are replaced
    result.current.playlist.replaceUpcoming(['file:///e.mp3']);

    // Then the tail is removed back to front and the new uri appended
    expect(fake.calls).toEqual([
      { method: 'remove', arguments: [3] },
      { method: 'remove', arguments: [2] },
      { method: 'add', arguments: [{ uri: 'file:///e.mp3' }] },
    ]);
    expect(fake.sources).toEqual(['file:///a.mp3', 'file:///b.mp3', 'file:///e.mp3']);
  });

  it('clears every native item', () => {
    // Given a loaded window
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3'], 0);

    // When the controller clears
    result.current.playlist.clear();

    // Then no items remain
    expect(fake.sources).toEqual([]);
  });

  it('reads the live native index', () => {
    // Given a loaded window
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3'], 0);

    // When native moves to the next item without a re-render
    fake.moveNatively(1);

    // Then the controller reports the moved index
    expect(result.current.playlist.currentIndex()).toBe(1);
  });

  it('activates the lock screen once with only next and previous controls', () => {
    // Given a mounted controller that has not shown the lock screen
    const { result } = renderHook(() => useAudioPlaylistController());

    // When a track is shown
    result.current.playlist.showOnLockScreen({ title: 'Song', artist: 'Band' });

    // Then the lock screen activates with prev/next and no seek buttons
    expect(fake.calls).toEqual([
      {
        method: 'setActiveForLockScreen',
        arguments: [
          true,
          { title: 'Song', artist: 'Band' },
          { showNextTrack: true, showPreviousTrack: true },
        ],
      },
    ]);
  });

  it('updates the metadata instead of re-activating once the lock screen is active', () => {
    // Given the lock screen already shows a track
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.showOnLockScreen({ title: 'First' });
    fake.calls.length = 0;

    // When another track is shown
    result.current.playlist.showOnLockScreen({ title: 'Second', artworkUrl: 'https://art/2.jpg' });

    // Then only the metadata is updated
    expect(fake.calls).toEqual([
      {
        method: 'updateLockScreenMetadata',
        arguments: [{ title: 'Second', artworkUrl: 'https://art/2.jpg' }],
      },
    ]);
  });

  it('re-activates the lock screen when the upcoming tail outgrows the cached timeline', () => {
    // Given a three-item window with the middle track showing on the lock screen
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3'], 1);
    result.current.playlist.showOnLockScreen({ title: 'Song' });
    fake.calls.length = 0;

    // When two upcoming items replace the single queued one
    result.current.playlist.replaceUpcoming(['file:///d.mp3', 'file:///e.mp3']);

    // Then the tail is rebuilt and the session is re-activated with the larger timeline
    expect(fake.calls.at(-1)).toEqual({
      method: 'setActiveForLockScreen',
      arguments: [true, { title: 'Song' }, { showNextTrack: true, showPreviousTrack: true }],
    });
    expect(fake.lockScreenSession()?.timelineCount).toBe(4);
  });

  it('keeps the session connected when the upcoming tail keeps the same size', () => {
    // Given a three-item window with the middle track showing
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3'], 1);
    result.current.playlist.showOnLockScreen({ title: 'Song' });
    fake.calls.length = 0;

    // When the queued item is swapped for another
    result.current.playlist.replaceUpcoming(['file:///d.mp3']);

    // Then only the native tail changes
    expect(fake.calls.map((call) => call.method)).toEqual(['remove', 'add']);
  });

  it('re-activates after a load that grows past the cached timeline', () => {
    // Given a two-item window showing
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3'], 0);
    result.current.playlist.showOnLockScreen({ title: 'A' });
    fake.calls.length = 0;

    // When a three-item window loads and shows another track
    result.current.playlist.load(['file:///b.mp3', 'file:///c.mp3', 'file:///d.mp3'], 1);
    result.current.playlist.showOnLockScreen({ title: 'C' });

    // Then the session is re-activated with the larger timeline
    expect(fake.calls.at(-1)).toEqual({
      method: 'setActiveForLockScreen',
      arguments: [true, { title: 'C' }, { showNextTrack: true, showPreviousTrack: true }],
    });
  });

  it('updates metadata after a load that fits the cached timeline', () => {
    // Given a three-item window showing
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3'], 1);
    result.current.playlist.showOnLockScreen({ title: 'B' });
    fake.calls.length = 0;

    // When another three-item window loads and shows another track
    result.current.playlist.load(['file:///b.mp3', 'file:///c.mp3', 'file:///d.mp3'], 1);
    result.current.playlist.showOnLockScreen({ title: 'C' });

    // Then the metadata updates without reconnecting the session
    expect(fake.calls.at(-1)).toEqual({
      method: 'updateLockScreenMetadata',
      arguments: [{ title: 'C' }],
    });
  });

  it('keeps the session connected when the same track is reloaded', () => {
    // Given a three-item window showing
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3'], 1);
    result.current.playlist.showOnLockScreen({ title: 'B' });
    fake.calls.length = 0;

    // When the same window loads again with unchanged metadata
    result.current.playlist.load(['file:///a.mp3', 'file:///b.mp3', 'file:///c.mp3'], 1);
    result.current.playlist.showOnLockScreen({ title: 'B' });

    // Then the metadata is sent to the first session instead of rebuilding it
    expect(fake.calls.at(-1)).toEqual({
      method: 'updateLockScreenMetadata',
      arguments: [{ title: 'B' }],
    });
    expect(fake.sessionBuildCount()).toBe(1);
  });

  it('ignores a lock screen refresh while the lock screen is inactive', () => {
    // Given an inactive controller
    const { result } = renderHook(() => useAudioPlaylistController());

    // When a refresh is requested before any track shows
    result.current.playlist.refreshLockScreen();

    // Then native is not touched
    expect(fake.calls).toEqual([]);
  });

  it('refreshes the active lock screen with a play-state toggle instead of a rebuild', () => {
    // Given a track showing on the lock screen
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3'], 0);
    result.current.playlist.showOnLockScreen({ title: 'Song' });
    result.current.playlist.play();
    fake.calls.length = 0;

    // When a refresh is requested
    result.current.playlist.refreshLockScreen();

    // Then playback is toggled so the session republishes its state, on the same session
    expect(fake.calls.map((call) => call.method)).toEqual(['pause', 'play']);
    expect(fake.sessionBuildCount()).toBe(1);
  });

  it('skips the lock screen refresh when native has already stopped playing', () => {
    // Given a track showing on the lock screen that native has paused, before JS status catches up
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.load(['file:///a.mp3'], 0);
    result.current.playlist.showOnLockScreen({ title: 'Song' });
    fake.calls.length = 0;

    // When a refresh is requested
    result.current.playlist.refreshLockScreen();

    // Then playback is not toggled, so a pause is never overridden and focus is not re-requested
    expect(fake.calls).toEqual([]);
  });

  it('deactivates the lock screen and re-activates on the next show', () => {
    // Given the lock screen is active
    const { result } = renderHook(() => useAudioPlaylistController());
    result.current.playlist.showOnLockScreen({ title: 'First' });
    fake.calls.length = 0;

    // When it is hidden and a track is shown again
    result.current.playlist.hideFromLockScreen();
    result.current.playlist.showOnLockScreen({ title: 'Again' });

    // Then it deactivates, then activates afresh
    expect(fake.calls.map((call) => call.arguments[0])).toEqual([false, true]);
    expect(fake.calls.map((call) => call.method)).toEqual([
      'setActiveForLockScreen',
      'setActiveForLockScreen',
    ]);
  });

  it('does nothing when hiding an inactive lock screen', () => {
    // Given the lock screen was never shown
    const { result } = renderHook(() => useAudioPlaylistController());

    // When it is hidden
    result.current.playlist.hideFromLockScreen();

    // Then native is not touched
    expect(fake.calls).toEqual([]);
  });

  it('loops the current track while repeating and stops looping after', () => {
    // Given a mounted controller
    const { result } = renderHook(() => useAudioPlaylistController());

    // When repeat turns on, then off
    result.current.playlist.setRepeatsCurrent(true);
    result.current.playlist.setRepeatsCurrent(false);

    // Then native loops the single track, then loops nothing
    expect(fake.calls).toEqual([
      { method: 'loop', arguments: ['single'] },
      { method: 'loop', arguments: ['none'] },
    ]);
  });

  it('skips the loop write when the repeat setting is unchanged', () => {
    // Given native is not looping
    const { result } = renderHook(() => useAudioPlaylistController());

    // When repeat is turned off again
    result.current.playlist.setRepeatsCurrent(false);

    // Then native is not written to
    expect(fake.calls).toEqual([]);
  });

  it('writes the playback volume to native', () => {
    // Given a native playlist
    const { result } = renderHook(() => useAudioPlaylistController());

    // When the volume is set to a quarter
    result.current.playlist.setVolume(0.25);

    // Then native receives that volume
    expect(fake.calls).toEqual([{ method: 'volume', arguments: [0.25] }]);
  });

  it('delivers native track changes until unsubscribed', () => {
    // Given a listener subscribed to track changes
    const { result } = renderHook(() => useAudioPlaylistController());
    let changes = 0;
    const unsubscribe = result.current.playlist.subscribeToTrackChanges(() => {
      changes += 1;
    });

    // When native moves, the listener unsubscribes, and native moves again
    fake.moveNatively(1);
    unsubscribe();
    fake.moveNatively(2);

    // Then only the first move was delivered
    expect(changes).toBe(1);
  });

  it('forwards play, pause and seek to native', async () => {
    // Given a mounted controller
    const { result } = renderHook(() => useAudioPlaylistController());

    // When the transport is used
    result.current.playlist.play();
    result.current.playlist.pause();
    await result.current.playlist.seekTo(42);

    // Then each command reaches native
    expect(fake.calls).toEqual([
      { method: 'play', arguments: [] },
      { method: 'pause', arguments: [] },
      { method: 'seekTo', arguments: [42] },
    ]);
  });

  it('maps the native status to playback status', () => {
    // Given native reports a playing track that has just finished
    useAudioPlaylistStatusSpy.mockImplementation(() =>
      makeAudioPlaylistStatus({
        playing: true,
        currentTime: 12,
        duration: 180,
        didJustFinish: true,
      }),
    );

    // When the controller mounts
    const { result } = renderHook(() => useAudioPlaylistController());

    // Then the status carries the playback fields
    expect(result.current.status).toEqual({
      isPlaying: true,
      currentTime: 12,
      duration: 180,
      didJustFinish: true,
    });
  });

  it('keeps method identity stable across status updates', () => {
    // Given a controller whose status source publishes progress
    let publishStatus: (status: AudioPlaylistStatus) => void = () => {};
    const initialStatus = makeAudioPlaylistStatus({ playing: true });
    useAudioPlaylistStatusSpy.mockImplementation(function StatusSource(): AudioPlaylistStatus {
      const [status, setStatus] = useState(initialStatus);
      publishStatus = setStatus;
      return status;
    });
    const { result } = renderHook(() => useAudioPlaylistController());
    const loadBefore = result.current.playlist.load;

    // When the playback position advances
    act(() => publishStatus({ ...initialStatus, currentTime: 5 }));

    // Then the status changes but the methods keep their identity
    expect(result.current.status.currentTime).toBe(5);
    expect(result.current.playlist.load).toBe(loadBefore);
  });
});
