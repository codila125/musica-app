import { afterEach, beforeEach, describe, expect, it, jest, mock } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import { SLEEP_TIMER_OFF, startTimedSleep } from '@/features/sleep-timer/sleep-timer.service';
import { getSleepTimer, setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';
import {
  type SleepTimerEnforcementOptions,
  useSleepTimerEnforcement,
} from './use-sleep-timer-enforcement';

type PlaybackProps = Omit<SleepTimerEnforcementOptions, 'pause'>;

const START = 1_000_000;
const PLAYING: PlaybackProps = { isPlaying: true, currentTime: 30, duration: 200 };

function renderEnforcement(initialProps: PlaybackProps) {
  const pause = mock(() => {});
  const view = renderHook((props: PlaybackProps) => useSleepTimerEnforcement({ ...props, pause }), {
    initialProps,
  });
  return { ...view, pause };
}

beforeEach(() => {
  jest.useFakeTimers({ now: START });
});

afterEach(() => {
  act(() => setSleepTimer(SLEEP_TIMER_OFF));
  jest.useRealTimers();
});

describe('useSleepTimerEnforcement', () => {
  it('pauses playback and clears the timer once a timed sleep ends', () => {
    // Given music playing with a one-minute sleep timer
    const { pause } = renderEnforcement(PLAYING);
    act(() => setSleepTimer(startTimedSleep(1, START)));

    // When a minute passes
    act(() => jest.advanceTimersByTime(60_000));

    // Then playback pauses once and the timer is off
    expect(pause).toHaveBeenCalledTimes(1);
    expect(getSleepTimer()).toEqual(SLEEP_TIMER_OFF);
  });

  it('pauses on the next progress report when timers are stopped in the background', () => {
    // Given a one-minute sleep timer whose ticks stop, as they do with the screen off
    const { rerender, pause } = renderEnforcement(PLAYING);
    act(() => setSleepTimer(startTimedSleep(1, START)));
    jest.setSystemTime(START + 60_000);

    // When playback reports its position after the minute
    rerender({ ...PLAYING, currentTime: 90 });

    // Then playback pauses
    expect(pause).toHaveBeenCalledTimes(1);
    expect(getSleepTimer()).toEqual(SLEEP_TIMER_OFF);
  });

  it('fades the volume out as a timed sleep ends', () => {
    // Given music playing with a one-minute sleep timer
    const { result } = renderEnforcement(PLAYING);
    act(() => setSleepTimer(startTimedSleep(1, START)));

    // When five seconds are left
    act(() => jest.advanceTimersByTime(55_000));

    // Then the volume is halfway faded
    expect(result.current).toBe(0.5);
  });

  it('restores full volume after the sleep pause', () => {
    // Given a timed sleep that has paused playback
    const { result, rerender } = renderEnforcement(PLAYING);
    act(() => setSleepTimer(startTimedSleep(1, START)));
    act(() => jest.advanceTimersByTime(60_000));

    // When playback reports it has paused
    rerender({ ...PLAYING, isPlaying: false });

    // Then the next play starts at full volume
    expect(result.current).toBe(1);
  });

  it('keeps music paused when a timed sleep ends during an interruption', () => {
    // Given playback paused by a phone call, with a one-minute sleep timer
    const { pause } = renderEnforcement({ ...PLAYING, isPlaying: false });
    act(() => setSleepTimer(startTimedSleep(1, START)));

    // When a minute passes
    act(() => jest.advanceTimersByTime(60_000));

    // Then the timer is off and the music does not resume after the call
    expect(getSleepTimer()).toEqual(SLEEP_TIMER_OFF);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('pauses at the end of the current track', () => {
    // Given an end-of-track timer during playback
    const { rerender, pause } = renderEnforcement(PLAYING);
    act(() => setSleepTimer({ kind: 'end-of-track' }));

    // When the track reaches its last second
    rerender({ ...PLAYING, currentTime: 199.5 });

    // Then playback pauses and the timer is off
    expect(pause).toHaveBeenCalledTimes(1);
    expect(getSleepTimer()).toEqual(SLEEP_TIMER_OFF);
  });
});
