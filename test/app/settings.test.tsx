import { describe, expect, it, mock } from 'bun:test';
import { act, render, screen } from '@testing-library/react';

let isFocused = false;

mock.module('expo-router', () => ({
  useIsFocused: () => isFocused,
}));

const { default: SettingsScreen } = await import('@/app/settings');

describe('SettingsScreen', () => {
  it('renders settings content in a vertical scroll view', async () => {
    // Given settings content can exceed the available screen height

    // When the settings screen renders
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // Then the content is hosted by the screen's scroll container
    expect(getComputedStyle(screen.getByTestId('settings-scroll-view')).overflowY).toBe('auto');
  });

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

  it('shows source radios inside the Settings source cards', async () => {
    // Given the Settings tab is focused
    isFocused = true;

    // When the settings screen renders
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // Then source selection is placed on the source information cards
    expect(screen.getByRole('radio', { name: 'Local music' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Jellyfin' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Subsonic' })).toBeTruthy();
    isFocused = false;
  });
});
