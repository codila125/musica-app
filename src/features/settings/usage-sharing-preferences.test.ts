import { afterAll, afterEach, describe, expect, it, spyOn } from 'bun:test';
import * as SecureStore from 'expo-secure-store';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import * as usageMonitoring from '@/lib/usage-monitoring';

await mockSecureStore();

const {
  applySavedUsageSharing,
  getUsageSharingChoice,
  getUsageSharingEnabled,
  saveUsageSharingChoice,
  saveUsageSharingEnabled,
} = await import('./usage-sharing-preferences');

const STORAGE_KEY = 'privacy.usage-sharing-enabled';
const setUsageSharingSpy = spyOn(usageMonitoring, 'setUsageSharing');

afterEach(() => {
  setUsageSharingSpy.mockClear();
});

afterAll(() => {
  setUsageSharingSpy.mockRestore();
});

describe('usage sharing preference', () => {
  it('stays undecided and not sharing until the listener answers', async () => {
    // Given nothing has been saved

    // When the saved choice is applied at launch
    const choice = await applySavedUsageSharing();

    // Then the listener is undecided and Observe is told not to collect
    expect(choice).toBe('undecided');
    expect(getUsageSharingEnabled()).toBe(false);
    expect(setUsageSharingSpy).toHaveBeenCalledWith(false);
  });

  it('shares once the listener agrees', async () => {
    // Given the listener has not answered

    // When they agree to share
    await saveUsageSharingChoice('shared');

    // Then the choice is saved and Observe collects
    expect(getUsageSharingChoice()).toBe('shared');
    expect(setUsageSharingSpy).toHaveBeenCalledWith(true);
  });

  it('keeps sharing off on the next launch once declined', async () => {
    // Given the listener declined
    await saveUsageSharingChoice('declined');
    setUsageSharingSpy.mockClear();

    // When the saved choice is applied at the next launch
    const choice = await applySavedUsageSharing();

    // Then Observe stays off
    expect(choice).toBe('declined');
    expect(setUsageSharingSpy).toHaveBeenCalledWith(false);
  });

  it('applies a saved agreement at the next launch', async () => {
    // Given the listener agreed earlier
    await saveUsageSharingChoice('shared');
    setUsageSharingSpy.mockClear();

    // When the saved choice is applied at the next launch
    await applySavedUsageSharing();

    // Then Observe collects
    expect(setUsageSharingSpy).toHaveBeenCalledWith(true);
  });

  it('maps the Settings toggle onto shared and declined', async () => {
    // Given the listener shares
    await saveUsageSharingEnabled(true);
    const choiceWhenOn = getUsageSharingChoice();

    // When the toggle is turned off
    await saveUsageSharingEnabled(false);

    // Then the choice is shared, then declined
    expect(choiceWhenOn).toBe('shared');
    expect(getUsageSharingChoice()).toBe('declined');
  });

  it('keeps sharing for a tester who turned it on before the prompt existed', async () => {
    // Given an older build stored a true boolean
    await SecureStore.setItemAsync(STORAGE_KEY, 'true');

    // When the saved choice is applied
    const choice = await applySavedUsageSharing();

    // Then it counts as an agreement
    expect(choice).toBe('shared');
  });

  it('keeps a tester who turned it off before the prompt existed declined', async () => {
    // Given an older build stored a false boolean
    await SecureStore.setItemAsync(STORAGE_KEY, 'false');

    // When the saved choice is applied
    const choice = await applySavedUsageSharing();

    // Then it counts as a refusal
    expect(choice).toBe('declined');
  });
});
