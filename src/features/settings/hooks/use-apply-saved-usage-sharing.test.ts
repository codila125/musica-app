import { afterAll, afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { Alert } from 'react-native';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import * as usageMonitoring from '@/lib/usage-monitoring';

await mockSecureStore();

const { saveUsageSharingChoice } = await import('@/features/settings/usage-sharing-preferences');
const { useApplySavedUsageSharing } = await import('./use-apply-saved-usage-sharing');

const setUsageSharingSpy = spyOn(usageMonitoring, 'setUsageSharing');
const warnSpy = spyOn(console, 'warn').mockImplementation(() => undefined);
const alertSpy = spyOn(Alert, 'alert').mockImplementation(() => {});

afterEach(() => {
  setUsageSharingSpy.mockClear();
  alertSpy.mockClear();
});

afterAll(() => {
  setUsageSharingSpy.mockRestore();
  warnSpy.mockRestore();
  alertSpy.mockRestore();
});

describe('useApplySavedUsageSharing', () => {
  it('warns instead of crashing when the saved choice cannot be applied', async () => {
    // Given the device cannot save the consent change
    const failure = new Error('preferences unavailable');
    setUsageSharingSpy.mockRejectedValueOnce(failure);

    // When the app launches
    renderHook(() => useApplySavedUsageSharing());
    await act(async () => {});

    // Then the failure is logged and the app keeps running
    expect(warnSpy).toHaveBeenCalledWith('Failed to apply the saved usage sharing choice', failure);
  });

  it('asks the listener on a first launch', async () => {
    // Given nothing has been answered yet

    // When the app launches
    renderHook(() => useApplySavedUsageSharing());
    await act(async () => {});

    // Then the consent question is shown
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0]?.[0]).toBe('Help improve Musica?');
  });

  it('does not ask again once the listener has answered', async () => {
    // Given the listener already declined
    await saveUsageSharingChoice('declined');
    alertSpy.mockClear();

    // When the app launches
    renderHook(() => useApplySavedUsageSharing());
    await act(async () => {});

    // Then no question is shown
    expect(alertSpy).not.toHaveBeenCalled();
  });
});
