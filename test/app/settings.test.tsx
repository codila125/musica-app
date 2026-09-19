import { describe, expect, it } from 'bun:test';
import { act, render, screen } from '@testing-library/react';

import SettingsScreen from '@/app/settings';

describe('SettingsScreen', () => {
  it('shows the Settings heading', async () => {
    // Given the settings screen

    // When it is rendered
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // Then the Settings heading is visible
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('shows the music cache controls', async () => {
    // Given the settings screen

    // When it is rendered
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // Then the current cache and clear action are visible
    expect(screen.getByText('Downloaded music')).toBeTruthy();
    expect(screen.getByText('Clear cache')).toBeTruthy();
  });
});
