import { describe, expect, it } from 'bun:test';

import {
  describeSleepTimer,
  SLEEP_TIMER_OFF,
  type SleepCheck,
  sleepFadeFactor,
  sleepTimerAction,
  sleepTimerFromChoice,
  startTimedSleep,
} from './sleep-timer.service';

const NOW = 1_000_000;
const MINUTE = 60_000;

function makeCheck(overrides: Partial<SleepCheck> = {}): SleepCheck {
  return { nowMs: NOW, isPlaying: true, positionSeconds: 30, durationSeconds: 200, ...overrides };
}

describe('startTimedSleep', () => {
  it('ends the given number of minutes from now', () => {
    // Given the current time

    // When a 15-minute timer starts
    const timer = startTimedSleep(15, NOW);

    // Then it ends 15 minutes later
    expect(timer).toEqual({ kind: 'timed', endsAtMs: NOW + 15 * MINUTE });
  });
});

describe('sleepTimerAction', () => {
  it('lets playback continue while no timer is set', () => {
    // Given no sleep timer

    // When playback is checked
    const action = sleepTimerAction(SLEEP_TIMER_OFF, makeCheck());

    // Then nothing happens
    expect(action).toBe('continue');
  });

  it('lets playback continue before a timed sleep ends', () => {
    // Given a timer ending in a minute
    const timer = startTimedSleep(1, NOW);

    // When playback is checked half a minute in
    const action = sleepTimerAction(timer, makeCheck({ nowMs: NOW + MINUTE / 2 }));

    // Then playback continues
    expect(action).toBe('continue');
  });

  it('pauses playback once a timed sleep ends', () => {
    // Given a timer ending in a minute
    const timer = startTimedSleep(1, NOW);

    // When playback is checked after that minute
    const action = sleepTimerAction(timer, makeCheck({ nowMs: NOW + MINUTE }));

    // Then playback pauses
    expect(action).toBe('pause');
  });

  it('cancels a timed sleep that ends while already paused', () => {
    // Given a timer ending in a minute
    const timer = startTimedSleep(1, NOW);

    // When it ends while the listener has paused
    const action = sleepTimerAction(timer, makeCheck({ nowMs: NOW + MINUTE, isPlaying: false }));

    // Then the timer is cancelled instead of pausing a later resume
    expect(action).toBe('cancel');
  });

  it('pauses at the end of the current track', () => {
    // Given an end-of-track timer

    // When the track is within its last second
    const action = sleepTimerAction(
      { kind: 'end-of-track' },
      makeCheck({ positionSeconds: 199.5, durationSeconds: 200 }),
    );

    // Then playback pauses before the next track starts
    expect(action).toBe('pause');
  });

  it('waits while the current track has time left', () => {
    // Given an end-of-track timer

    // When the track still has a few seconds to go
    const action = sleepTimerAction(
      { kind: 'end-of-track' },
      makeCheck({ positionSeconds: 195, durationSeconds: 200 }),
    );

    // Then playback continues
    expect(action).toBe('continue');
  });

  it('waits while the track length is still unknown', () => {
    // Given an end-of-track timer

    // When the track has just loaded with no duration yet
    const action = sleepTimerAction(
      { kind: 'end-of-track' },
      makeCheck({ positionSeconds: 0, durationSeconds: 0 }),
    );

    // Then playback continues
    expect(action).toBe('continue');
  });
});

describe('sleepFadeFactor', () => {
  it('keeps full volume until the last ten seconds', () => {
    // Given a timer ending in a minute
    const timer = startTimedSleep(1, NOW);

    // When eleven seconds remain
    const factor = sleepFadeFactor(timer, NOW + MINUTE - 11_000);

    // Then volume is untouched
    expect(factor).toBe(1);
  });

  it('fades out across the last ten seconds', () => {
    // Given a timer ending in a minute
    const timer = startTimedSleep(1, NOW);

    // When five seconds remain
    const factor = sleepFadeFactor(timer, NOW + MINUTE - 5_000);

    // Then volume is at half
    expect(factor).toBe(0.5);
  });

  it('keeps full volume for an end-of-track timer', () => {
    // Given an end-of-track timer

    // When the fade is read
    const factor = sleepFadeFactor({ kind: 'end-of-track' }, NOW);

    // Then volume is untouched
    expect(factor).toBe(1);
  });
});

describe('sleepTimerFromChoice', () => {
  it('starts a timed sleep for a minutes choice', () => {
    // Given the 45-minute menu choice

    // When it is chosen
    const timer = sleepTimerFromChoice('45', NOW);

    // Then a 45-minute timer starts
    expect(timer).toEqual(startTimedSleep(45, NOW));
  });

  it('waits for the end of the track for that choice', () => {
    // Given the end-of-track menu choice

    // When it is chosen
    const timer = sleepTimerFromChoice('end-of-track', NOW);

    // Then the timer waits for the track to end
    expect(timer).toEqual({ kind: 'end-of-track' });
  });

  it('turns the timer off for any other choice', () => {
    // Given the turn-off menu choice

    // When it is chosen
    const timer = sleepTimerFromChoice('off', NOW);

    // Then no timer is set
    expect(timer).toEqual(SLEEP_TIMER_OFF);
  });
});

describe('describeSleepTimer', () => {
  it('shows the minutes left of a timed sleep, rounded up', () => {
    // Given a 30-minute timer

    // When it is described with 12 and a half minutes left
    const description = describeSleepTimer(startTimedSleep(30, NOW), NOW + 17.5 * MINUTE);

    // Then the countdown shows 13 minutes
    expect(description).toEqual({ countdown: '13m', label: 'Sleep timer, 13 minutes left' });
  });

  it('describes an end-of-track timer without a countdown', () => {
    // Given an end-of-track timer

    // When it is described
    const description = describeSleepTimer({ kind: 'end-of-track' }, NOW);

    // Then it names the end of the track
    expect(description).toEqual({
      countdown: null,
      label: 'Sleep timer, at the end of this track',
    });
  });

  it('describes no timer as off', () => {
    // Given no sleep timer

    // When it is described
    const description = describeSleepTimer(SLEEP_TIMER_OFF, NOW);

    // Then it reads as off
    expect(description).toEqual({ countdown: null, label: 'Sleep timer off' });
  });
});
