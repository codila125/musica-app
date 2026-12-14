import { describe, expect, it, mock } from 'bun:test';
import { act, render, screen } from '@testing-library/react';

import { makeExpoRouterMock } from '@/app-shell/expo-router.test-support';

let isFocused = false;

// The real module cannot load under Bun, so there is nothing to restore after this file.
mock.module('expo-router', () => makeExpoRouterMock({ isFocused: () => isFocused }));

const { default: SettingsScreen } = await import('@/app/settings');
const { Spacing, TabBarHeight } = await import('@/shared/theme');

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

  it('shows the volume normalization control', async () => {
    // Given the settings screen

    // When it is rendered
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // Then normalization can be switched
    expect(screen.getByText('Volume normalization')).toBeTruthy();
    expect(screen.getByText('Turn normalization off')).toBeTruthy();
  });

  it('lets the listener turn on sharing usage and crash data', async () => {
    // Given the settings screen

    // When it is rendered
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // Then data sharing is off until the listener switches it on
    expect(screen.getByText('Share usage and crash data')).toBeTruthy();
    expect(screen.getByText('Turn sharing on')).toBeTruthy();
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

  it('lets the last card scroll clear of the tab bar instead of clipping above it', async () => {
    // Given the settings screen
    render(<SettingsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    // When its scroll content is laid out
    const content = screen.getByTestId('settings-scroll-view').firstElementChild;

    // Then the room for the tab bar sits inside the scrolling content
    expect(content && getComputedStyle(content).paddingBottom).toBe(
      `${TabBarHeight + Spacing.four}px`,
    );
  });
});
