import { describe, expect, it } from 'bun:test';

import {
  notifySourceAvailabilityChanged,
  subscribeToSourceAvailability,
} from './source-availability-events';

describe('source availability events', () => {
  it('notifies subscribers until they unsubscribe', () => {
    // Given a listener subscribed to source availability changes
    let calls = 0;
    const unsubscribe = subscribeToSourceAvailability(() => {
      calls += 1;
    });

    // When availability changes and then the listener unsubscribes
    notifySourceAvailabilityChanged();
    unsubscribe();
    notifySourceAvailabilityChanged();

    // Then it receives only the notification sent while subscribed
    expect(calls).toBe(1);
  });
});
