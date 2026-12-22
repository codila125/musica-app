import { describe, expect, it, mock } from 'bun:test';

import { createOneTimeSignal } from './one-time-signal';

describe('createOneTimeSignal', () => {
  it('reaches those who wait, once', () => {
    // Given someone waiting
    const signal = createOneTimeSignal();
    const listener = mock(() => {});
    signal.listen(listener);
    const callsBefore = listener.mock.calls.length;

    // When it is sent twice
    signal.send();
    signal.send();

    // Then they hear it once
    expect(callsBefore).toBe(0);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('answers at once when it was already sent', () => {
    // Given a signal in the past
    const signal = createOneTimeSignal();
    signal.send();
    const listener = mock(() => {});

    // When someone asks
    signal.listen(listener);

    // Then they need not wait
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('leaves alone those who stopped waiting', () => {
    // Given someone who gave up
    const signal = createOneTimeSignal();
    const listener = mock(() => {});
    signal.listen(listener)();

    // When it is sent
    signal.send();

    // Then they hear nothing
    expect(listener).not.toHaveBeenCalled();
  });
});
