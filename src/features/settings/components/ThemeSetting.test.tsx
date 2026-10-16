import { describe, expect, it } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { getThemePreference, saveThemePreference } from '@/shared/theme-preference.store';
import { ThemeSetting } from './ThemeSetting';

describe('ThemeSetting', () => {
  it('offers the system appearance and each Horizon palette', async () => {
    // Given the app follows the system appearance
    await saveThemePreference('system');

    // When the theme setting renders
    render(<ThemeSetting />);

    // Then every choice is listed
    const labels = screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'));
    expect(labels).toEqual(['Match system', 'Sunset', 'Dusk', 'Night']);
  });

  it('switches the app to the palette the user taps', async () => {
    // Given the app follows the system appearance
    await saveThemePreference('system');
    render(<ThemeSetting />);

    // When the user taps Night
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Night'));
    });

    // Then Night becomes the theme and is shown as selected
    expect(getThemePreference()).toBe('night');
    expect(screen.getByLabelText('Night').getAttribute('aria-checked')).toBe('true');
  });
});
