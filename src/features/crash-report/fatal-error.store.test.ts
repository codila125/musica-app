import { afterEach, describe, expect, it, mock, setSystemTime } from 'bun:test';

import {
  clearFatalError,
  getFatalError,
  showFatalError,
  subscribeToFatalError,
} from './fatal-error.store';

afterEach(() => {
  clearFatalError();
  setSystemTime();
});

describe('fatal error store', () => {
  it('holds the fatal error with its time until it is cleared', () => {
    // Given a fatal error shown at a known time
    setSystemTime(new Date('2026-12-08T09:30:00.000Z'));
    const error = new Error('boom');
    showFatalError(error);

    // When the state is read, then cleared
    const shown = getFatalError();
    clearFatalError();

    // Then it described the error, and is empty afterwards
    expect(shown).toEqual({
      status: 'fatal',
      caught: { error, occurredAt: new Date('2026-12-08T09:30:00.000Z') },
    });
    expect(getFatalError()).toEqual({ status: 'none' });
  });

  it('notifies listeners until they unsubscribe', () => {
    // Given a subscribed listener
    const listener = mock();
    const unsubscribe = subscribeToFatalError(listener);

    // When an error is shown, then the listener unsubscribes and another is shown
    showFatalError(new Error('first'));
    unsubscribe();
    showFatalError(new Error('second'));

    // Then only the first change was announced
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps the newest error', () => {
    // Given a fatal error is showing
    showFatalError(new Error('first'));
    const newest = new Error('second');

    // When a second one arrives
    showFatalError(newest);

    // Then the state describes the newest
    expect(getFatalError()).toMatchObject({ status: 'fatal', caught: { error: newest } });
  });
});
