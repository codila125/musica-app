import { afterAll, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import * as usageMonitoring from '@/lib/usage-monitoring';
import { useApplySavedUsageSharing } from './use-apply-saved-usage-sharing';

const setUsageSharingSpy = spyOn(usageMonitoring, 'setUsageSharing');
const warnSpy = spyOn(console, 'warn').mockImplementation(() => undefined);

afterAll(() => {
  setUsageSharingSpy.mockRestore();
  warnSpy.mockRestore();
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
});
