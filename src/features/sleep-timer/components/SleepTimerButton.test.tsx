import { afterEach, describe, expect, it } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SLEEP_TIMER_OFF } from '@/features/sleep-timer/sleep-timer.service';
import { getSleepTimer, setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';
import { mockMenuView } from '@/lib/menu-view.test-support';

await mockMenuView();

const { SleepTimerButton } = await import('./SleepTimerButton');

afterEach(() => {
  act(() => setSleepTimer(SLEEP_TIMER_OFF));
});

describe('SleepTimerButton', () => {
  it('starts a timed sleep from its menu', () => {
    // Given no sleep timer
    render(<SleepTimerButton />);

    // When the listener picks 30 minutes
    fireEvent.click(screen.getByLabelText('Sleep timer off'));
    fireEvent.click(screen.getByText('30 minutes'));

    // Then the countdown shows and announces 30 minutes
    expect(screen.getByText('30m')).toBeTruthy();
    expect(screen.getByLabelText('Sleep timer, 30 minutes left')).toBeTruthy();
  });

  it('turns an active timer off from its menu', () => {
    // Given an end-of-track timer
    act(() => setSleepTimer({ kind: 'end-of-track' }));
    render(<SleepTimerButton />);

    // When the listener turns it off
    fireEvent.click(screen.getByLabelText('Sleep timer, at the end of this track'));
    fireEvent.click(screen.getByText('Turn off sleep timer'));

    // Then no timer is set
    expect(getSleepTimer()).toEqual(SLEEP_TIMER_OFF);
  });

  it('offers no turn-off choice while no timer is set', () => {
    // Given no sleep timer
    render(<SleepTimerButton />);

    // When the menu opens
    fireEvent.click(screen.getByLabelText('Sleep timer off'));

    // Then there is nothing to turn off
    expect(screen.queryByText('Turn off sleep timer')).toBeNull();
  });
});
