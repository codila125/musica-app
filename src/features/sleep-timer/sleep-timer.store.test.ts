import { afterEach, describe, expect, it, mock } from 'bun:test';

import { SLEEP_TIMER_OFF, startTimedSleep } from './sleep-timer.service';
import { getSleepTimer, setSleepTimer, subscribeToSleepTimer } from './sleep-timer.store';

afterEach(() => {
  setSleepTimer(SLEEP_TIMER_OFF);
});

describe('sleep timer store', () => {
  it('starts with no timer', () => {
    // Given a fresh app session

    // When the timer is read
    const timer = getSleepTimer();

    // Then no timer is set
    expect(timer).toEqual(SLEEP_TIMER_OFF);
  });

  it('notifies subscribers when a timer is set', () => {
    // Given a subscriber
    const listener = mock(() => {});
    const unsubscribe = subscribeToSleepTimer(listener);

    // When a timer is set
    const timer = startTimedSleep(30, 0);
    setSleepTimer(timer);
    unsubscribe();

    // Then the subscriber is told and the new timer is current
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getSleepTimer()).toBe(timer);
  });

  it('stops notifying after unsubscribing', () => {
    // Given a subscriber that has unsubscribed
    const listener = mock(() => {});
    subscribeToSleepTimer(listener)();

    // When a timer is set
    setSleepTimer({ kind: 'end-of-track' });

    // Then the former subscriber is not told
    expect(listener).not.toHaveBeenCalled();
  });
});
