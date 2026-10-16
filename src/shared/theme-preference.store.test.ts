import { describe, expect, it } from 'bun:test';
import {
  getThemePreference,
  saveThemePreference,
  subscribeToThemePreference,
} from './theme-preference.store';

describe('theme preference', () => {
  it('remembers the palette the user picks', async () => {
    // Given the app follows the system appearance
    await saveThemePreference('system');

    // When the user picks Dusk
    await saveThemePreference('dusk');

    // Then Dusk becomes the shared preference
    expect(getThemePreference()).toBe('dusk');
  });

  it('notifies subscribers when the palette changes', async () => {
    // Given a subscriber listening for theme changes
    let notifications = 0;
    const unsubscribe = subscribeToThemePreference(() => {
      notifications += 1;
    });

    // When the user picks Night
    await saveThemePreference('night');
    unsubscribe();

    // Then the subscriber hears about it once
    expect(notifications).toBe(1);
  });
});
