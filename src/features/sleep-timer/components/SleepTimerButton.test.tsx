import { afterEach, describe, expect, it } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { SLEEP_TIMER_OFF } from '@/features/sleep-timer/sleep-timer.service';
import { getSleepTimer, setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';

import { SleepTimerButton } from './SleepTimerButton';

function renderButton(): void {
  render(<SleepTimerButton color="text" glyphSize={26} />);
}

afterEach(() => {
  act(() => setSleepTimer(SLEEP_TIMER_OFF));
});

describe('SleepTimerButton', () => {
  it('starts a timed sleep from its sheet', () => {
    // Given no sleep timer
    renderButton();

    // When the listener picks 30 minutes
    fireEvent.click(screen.getByLabelText('Sleep timer off'));
    fireEvent.click(screen.getByLabelText('30 minutes'));

    // Then the countdown shows and announces 30 minutes, and the sheet closes
    expect(screen.getByText('30m')).toBeTruthy();
    expect(screen.getByLabelText('Sleep timer, 30 minutes left')).toBeTruthy();
    expect(screen.queryByText('Music stops when the timer ends.')).toBeNull();
  });

  it('marks the time that was picked', () => {
    // Given a 45 minute timer
    renderButton();
    fireEvent.click(screen.getByLabelText('Sleep timer off'));
    fireEvent.click(screen.getByLabelText('45 minutes'));

    // When the sheet opens again
    fireEvent.click(screen.getByTestId('sleep-timer-button'));

    // Then only that tile is selected
    expect(screen.getByLabelText('45 minutes').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText('30 minutes').getAttribute('aria-selected')).toBe('false');
  });

  it('stops at the end of the track', () => {
    // Given no sleep timer
    renderButton();

    // When the listener picks the end of the track
    fireEvent.click(screen.getByLabelText('Sleep timer off'));
    fireEvent.click(screen.getByText('End of track'));

    // Then the timer waits for it
    expect(getSleepTimer()).toEqual({ kind: 'end-of-track' });
  });

  it('turns an active timer off from its sheet', () => {
    // Given an end-of-track timer
    act(() => setSleepTimer({ kind: 'end-of-track' }));
    renderButton();

    // When the listener turns it off
    fireEvent.click(screen.getByLabelText('Sleep timer, at the end of this track'));
    fireEvent.click(screen.getByText('Turn off timer'));

    // Then no timer is set
    expect(getSleepTimer()).toEqual(SLEEP_TIMER_OFF);
  });

  it('offers no turn-off choice while no timer is set', () => {
    // Given no sleep timer
    renderButton();

    // When the sheet opens
    fireEvent.click(screen.getByLabelText('Sleep timer off'));

    // Then there is nothing to turn off
    expect(screen.queryByText('Turn off timer')).toBeNull();
  });
});
