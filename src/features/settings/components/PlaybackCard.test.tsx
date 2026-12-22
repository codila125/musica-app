import { afterEach, describe, expect, it } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import {
  getNormalizationEnabled,
  saveNormalizationEnabled,
} from '@/features/player/normalization-preferences';
import { getPrefetchEnabled, savePrefetchEnabled } from '@/features/player/prefetch-preferences';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();
const SecureStore = await import('expo-secure-store');
const { PlaybackCard } = await import('./PlaybackCard');

function isOn(name: string): boolean {
  return screen.getByRole('switch', { name }).getAttribute('aria-checked') === 'true';
}

async function turnOff(name: string): Promise<void> {
  fireEvent.click(screen.getByRole('switch', { name }));
  await waitFor(() => expect(isOn(name)).toBe(false));
}

afterEach(async () => {
  await act(async () => {
    await saveNormalizationEnabled(true);
    await savePrefetchEnabled(true);
  });
});

describe('PlaybackCard', () => {
  it('stops evening out volume when switched off', async () => {
    // Given volume is evened out
    render(<PlaybackCard />);

    // When the listener turns it off
    await turnOff('Even out volume');

    // Then playback leaves the volume alone
    expect(getNormalizationEnabled()).toBe(false);
  });

  it('stops preparing the next song when switched off', async () => {
    // Given the next song is prepared
    render(<PlaybackCard />);

    // When the listener turns it off
    await turnOff('Prepare the next song');

    // Then the shared playback policy is off
    expect(getPrefetchEnabled()).toBe(false);
  });

  it('stops looking for lyrics online when switched off', async () => {
    // Given lyrics are looked up online
    render(<PlaybackCard />);
    await waitFor(() => expect(isOn('Find lyrics online')).toBe(true));

    // When the listener turns it off
    await turnOff('Find lyrics online');

    // Then the choice is remembered
    expect(await SecureStore.getItemAsync('lyrics.online-enabled')).toBe('false');
  });

  it('shows the lyrics choice saved in an earlier session', async () => {
    // Given online lyrics were turned off earlier
    await SecureStore.setItemAsync('lyrics.online-enabled', 'false');

    // When Settings opens
    render(<PlaybackCard />);

    // Then the switch is off
    await waitFor(() => expect(isOn('Find lyrics online')).toBe(false));
  });
});
