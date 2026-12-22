import { afterAll, afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { mockSecureStore } from '@/lib/secure-store.test-support';
import * as usageMonitoring from '@/lib/usage-monitoring';

await mockSecureStore();

const SecureStore = await import('expo-secure-store');
const { saveUsageSharingChoice } = await import('@/features/settings/usage-sharing-preferences');
const { UsageConsent } = await import('./UsageConsent');

const QUESTION = 'Help improve Musica?';
const STORAGE_KEY = 'privacy.usage-sharing-enabled';

const setUsageSharingSpy = spyOn(usageMonitoring, 'setUsageSharing');
const warnSpy = spyOn(console, 'warn').mockImplementation(() => undefined);

afterEach(() => {
  setUsageSharingSpy.mockClear();
  warnSpy.mockClear();
});

afterAll(() => {
  setUsageSharingSpy.mockRestore();
  warnSpy.mockRestore();
});

async function launch(): Promise<void> {
  await act(async () => {
    render(<UsageConsent />);
  });
}

async function answer(name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

describe('UsageConsent', () => {
  it('asks on a first launch, in words that name what is and is not sent', async () => {
    // Given nothing has been answered yet

    // When the app launches
    await launch();

    // Then the question names both, and nothing is collected meanwhile
    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(screen.getByText('Crash reports and launch times')).toBeTruthy();
    expect(screen.getByText('Never your music, server or logins')).toBeTruthy();
    expect(setUsageSharingSpy).toHaveBeenLastCalledWith(false);
  });

  it('stays until it is answered', async () => {
    // Given the question is showing
    await launch();

    // When the page behind it is pressed
    fireEvent.click(screen.getByLabelText('Close'));

    // Then the question is still there
    expect(screen.getByText(QUESTION)).toBeTruthy();
  });

  it('saves a refusal when the listener declines', async () => {
    // Given the question is showing
    await launch();

    // When they decline
    await answer('Don’t share');

    // Then the refusal is saved and the question is gone
    expect(await SecureStore.getItemAsync(STORAGE_KEY)).toBe('declined');
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  it('starts sharing when the listener agrees', async () => {
    // Given the question is showing
    await launch();

    // When they agree
    await answer('Share');

    // Then the agreement is saved and applied
    expect(await SecureStore.getItemAsync(STORAGE_KEY)).toBe('shared');
    expect(setUsageSharingSpy).toHaveBeenLastCalledWith(true);
  });

  it('does not ask again once the listener has answered', async () => {
    // Given the listener already declined
    await saveUsageSharingChoice('declined');

    // When the app launches
    await launch();

    // Then no question is shown
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  it('warns instead of crashing when the saved choice cannot be applied', async () => {
    // Given the device cannot save the consent change
    const failure = new Error('preferences unavailable');
    setUsageSharingSpy.mockRejectedValueOnce(failure);

    // When the app launches
    await launch();

    // Then the failure is logged and the app keeps running
    expect(warnSpy).toHaveBeenCalledWith('Failed to apply the saved usage sharing choice', failure);
  });

  it('warns instead of crashing when the answer cannot be saved', async () => {
    // Given the question is showing and applying the answer fails
    await launch();
    const failure = new Error('preferences unavailable');
    setUsageSharingSpy.mockRejectedValueOnce(failure);

    // When the listener answers
    await answer('Share');

    // Then the failure is logged
    await waitFor(() =>
      expect(warnSpy).toHaveBeenCalledWith('Failed to save the usage sharing choice', failure),
    );
  });
});
