import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act, render, screen } from '@testing-library/react';

import { makeExpoRouterMock } from '@/app-shell/expo-router.test-support';
import { mockExpoUpdates } from '@/lib/expo-updates.test-support';
import { DockContext } from '@/shared/layout/dock';

let isFocused = false;

// The real modules cannot load under Bun, so there is nothing to restore after this file.
mock.module('expo-router', () => makeExpoRouterMock({ isFocused: () => isFocused }));
mock.module('expo-constants', () => ({ default: { expoConfig: null } }));
mock.module('expo-linking', () => ({ openURL: async () => true }));
mockExpoUpdates();

const { default: SettingsScreen } = await import('@/app/settings');

async function renderSettings(): Promise<void> {
  await act(async () => {
    render(
      <DockContext value={{ left: 0, right: 0, nav: 86, player: 88 }}>
        <SettingsScreen />
      </DockContext>,
    );
  });
}

afterEach(() => {
  isFocused = false;
});

describe('SettingsScreen', () => {
  it('lists every section in order under the page title', async () => {
    // Given the Settings tab

    // When it opens
    await renderSettings();

    // Then the title comes first and the sections follow
    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(headings).toEqual([
      'Settings',
      'Appearance',
      'Music source',
      'Playback',
      'Storage',
      'Privacy',
      'About',
    ]);
  });

  it('defers source controls until the Settings tab is focused', async () => {
    // Given the Settings tab is not focused

    // When the page renders
    await renderSettings();

    // Then no source is checked yet
    expect(screen.queryByText('Jellyfin')).toBeNull();
    expect(screen.queryByText('Subsonic')).toBeNull();
  });

  it('offers a way to use every music source', async () => {
    // Given the Settings tab is focused and nothing is set up
    isFocused = true;

    // When the page renders
    await renderSettings();

    // Then servers can be connected and the phone's own music allowed
    expect(await screen.findByRole('button', { name: 'Connect Jellyfin' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect Subsonic' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeTruthy();
  });

  it('lets the last card scroll clear of the nav and the player', async () => {
    // Given the nav and mini player cover the bottom of the page
    await renderSettings();

    // When its scroll content is laid out
    const content = screen.getByTestId('settings-scroll-view').firstElementChild;

    // Then the room for them sits inside the scrolling content
    expect(content && getComputedStyle(content).paddingBottom).toBe(`${86 + 88 + 16}px`);
  });
});
