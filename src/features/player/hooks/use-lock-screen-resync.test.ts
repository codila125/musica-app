import { describe, expect, it, mock } from 'bun:test';
import { renderHook } from '@testing-library/react';

import { type LockScreenResyncOptions, useLockScreenResync } from './use-lock-screen-resync';

type PlaybackProps = Omit<LockScreenResyncOptions, 'refreshLockScreen'>;

const PLAYING_FIRST: PlaybackProps = {
  currentTrackId: 'first',
  isPlaying: true,
  currentTime: 30,
  isRepeatingCurrent: false,
};

function renderResync(initialProps: PlaybackProps) {
  const refreshLockScreen = mock(() => {});
  const view = renderHook(
    (props: PlaybackProps) => useLockScreenResync({ ...props, refreshLockScreen }),
    { initialProps },
  );
  return { ...view, refreshLockScreen };
}

describe('useLockScreenResync', () => {
  it('refreshes the lock screen when the track changes during playback', () => {
    // Given a track playing
    const { rerender, refreshLockScreen } = renderResync(PLAYING_FIRST);

    // When playback moves on to another track
    rerender({ ...PLAYING_FIRST, currentTrackId: 'second', currentTime: 0 });

    // Then the lock screen is refreshed once
    expect(refreshLockScreen).toHaveBeenCalledTimes(1);
  });

  it('leaves the lock screen alone when the track changes while paused', () => {
    // Given a paused track
    const paused = { ...PLAYING_FIRST, isPlaying: false };
    const { rerender, refreshLockScreen } = renderResync(paused);

    // When a remote skip changes the track without starting playback
    rerender({ ...paused, currentTrackId: 'second', currentTime: 0 });

    // Then playback is not toggled
    expect(refreshLockScreen).not.toHaveBeenCalled();
  });

  it('refreshes the lock screen when a repeating track wraps to its start', () => {
    // Given a track repeating near its end
    const repeating = { ...PLAYING_FIRST, isRepeatingCurrent: true, currentTime: 59 };
    const { rerender, refreshLockScreen } = renderResync(repeating);

    // When native loops it back to the start
    rerender({ ...repeating, currentTime: 0.5 });

    // Then the lock screen is refreshed once
    expect(refreshLockScreen).toHaveBeenCalledTimes(1);
  });

  it('leaves the lock screen alone when the position moves back outside repeat mode', () => {
    // Given a track playing normally
    const { rerender, refreshLockScreen } = renderResync({ ...PLAYING_FIRST, currentTime: 59 });

    // When the position jumps back, as a seek does
    rerender({ ...PLAYING_FIRST, currentTime: 0.5 });

    // Then nothing is refreshed
    expect(refreshLockScreen).not.toHaveBeenCalled();
  });

  it('leaves the lock screen alone while the same track plays on', () => {
    // Given a track playing
    const { rerender, refreshLockScreen } = renderResync(PLAYING_FIRST);

    // When its position advances
    rerender({ ...PLAYING_FIRST, currentTime: 30.5 });

    // Then nothing is refreshed
    expect(refreshLockScreen).not.toHaveBeenCalled();
  });
});
