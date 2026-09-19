import { describe, expect, it, mock } from 'bun:test';
import { act, render, screen } from '@testing-library/react';

mock.module('expo-router', () => ({
  useIsFocused: () => false,
}));

const { default: SettingsScreen } = await import('@/app/settings');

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
    expect(screen.getByText('Temporary playback cache')).toBeTruthy();
    expect(screen.getByText('Clear cache')).toBeTruthy();
  });

  it('defers source controls until the Settings tab is focused', async () => {
    // Given the Settings tab is not focused

    // When the settings screen renders
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // Then source controls are not mounted yet
    expect(screen.queryByText('Jellyfin server')).toBeNull();
    expect(screen.queryByText('Subsonic server')).toBeNull();
  });
});
