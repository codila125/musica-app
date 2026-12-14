import { afterAll, afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import * as usageMonitoring from '@/lib/usage-monitoring';

await mockSecureStore();

const { applySavedUsageSharing, getUsageSharingEnabled, saveUsageSharingEnabled } = await import(
  './usage-sharing-preferences'
);

const setUsageSharingSpy = spyOn(usageMonitoring, 'setUsageSharing');

afterEach(() => {
  setUsageSharingSpy.mockClear();
});

afterAll(() => {
  setUsageSharingSpy.mockRestore();
});

describe('usage sharing preference', () => {
  it('shares usage data until the listener turns it off', async () => {
    // Given nothing has been saved

    // When the saved choice is applied at launch
    await applySavedUsageSharing();

    // Then sharing is on and Observe is told so
    expect(getUsageSharingEnabled()).toBe(true);
    expect(setUsageSharingSpy).toHaveBeenCalledWith(true);
  });

  it('stops sharing as soon as the listener turns it off', async () => {
    // Given sharing is on

    // When the listener turns it off
    await saveUsageSharingEnabled(false);

    // Then the choice is saved and Observe stops collecting
    expect(getUsageSharingEnabled()).toBe(false);
    expect(setUsageSharingSpy).toHaveBeenCalledWith(false);
  });

  it('keeps sharing off on the next launch once turned off', async () => {
    // Given the listener turned sharing off
    await saveUsageSharingEnabled(false);
    setUsageSharingSpy.mockClear();

    // When the saved choice is applied at the next launch
    await applySavedUsageSharing();

    // Then Observe stays off
    expect(setUsageSharingSpy).toHaveBeenCalledWith(false);
  });
});
