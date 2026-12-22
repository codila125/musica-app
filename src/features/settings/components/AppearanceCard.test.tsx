import { beforeEach, describe, expect, it } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { getThemePreference, saveThemePreference } from '@/shared/theme-preference.store';

import { AppearanceCard } from './AppearanceCard';
import { ThemeReveal } from './ThemeReveal';

function checkedState(role: string, name: string): string | null {
  return screen.getByRole(role, { name }).getAttribute('aria-checked');
}

async function press(role: string, name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole(role, { name }));
  });
}

beforeEach(() => saveThemePreference('system'));

describe('AppearanceCard', () => {
  it('offers each palette and marks the one being shown', () => {
    // Given the app follows a system in light mode

    // When the card renders
    render(<AppearanceCard />);

    // Then every palette is listed and the one on screen is marked
    const labels = screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'));
    expect(labels).toEqual(['Sunset', 'Dusk', 'Night']);
    expect(checkedState('radio', 'Sunset')).toBe('true');
    expect(checkedState('switch', 'Match system')).toBe('true');
  });

  it('switches the app to the palette the listener taps', async () => {
    // Given the app follows the system, with the reveal in the shell
    render(
      <>
        <AppearanceCard />
        <ThemeReveal />
      </>,
    );

    // When the listener taps Night
    await press('radio', 'Night');

    // Then Night is saved, marked, and no longer follows the system
    expect(getThemePreference()).toBe('night');
    expect(checkedState('radio', 'Night')).toBe('true');
    expect(checkedState('switch', 'Match system')).toBe('false');
  });

  it('keeps the theme on screen when it stops matching the system', async () => {
    // Given the app follows a system in light mode
    render(<AppearanceCard />);

    // When matching is turned off
    await press('switch', 'Match system');

    // Then the theme that was showing stays
    expect(getThemePreference()).toBe('sunset');
  });

  it('follows the system again when matching is turned on', async () => {
    // Given Dusk was chosen
    await saveThemePreference('dusk');
    render(<AppearanceCard />);

    // When matching is turned on
    await press('switch', 'Match system');

    // Then the system decides
    expect(getThemePreference()).toBe('system');
  });
});
