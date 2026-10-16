import { describe, expect, it } from 'bun:test';
import { createPersistedPreference } from './persisted-preference';

function makeCountPreference() {
  return createPersistedPreference<number>({
    key: 'test.count',
    fallback: 1,
    parse: (stored) => (stored === null ? 1 : Number(stored)),
  });
}

describe('createPersistedPreference', () => {
  it('starts at the fallback value', () => {
    // Given a fresh preference

    // When it is read before anything is saved
    const preference = makeCountPreference();

    // Then it holds the fallback
    expect(preference.get()).toBe(1);
  });

  it('publishes saved values to subscribers', async () => {
    // Given a preference with a subscriber
    const preference = makeCountPreference();
    const heard: number[] = [];
    preference.subscribe(() => heard.push(preference.get()));

    // When a new value is saved
    await preference.save(3);

    // Then the subscriber sees it
    expect(heard).toEqual([3]);
  });
});
