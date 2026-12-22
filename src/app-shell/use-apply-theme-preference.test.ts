import { describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import type { ColorScheme } from '@/shared/palettes';
import { saveThemePreference } from '@/shared/theme-preference.store';

const appliedAppearances: (ColorScheme | 'unspecified')[] = [];
await mockModuleForFile('@/lib/appearance', () => ({
  setNativeAppearance: (scheme: ColorScheme | 'unspecified') => appliedAppearances.push(scheme),
}));

const { useApplyThemePreference } = await import('./use-apply-theme-preference');

describe('useApplyThemePreference', () => {
  it('says when the saved palette is known, so nothing is drawn in another one first', async () => {
    // Given the app has just started
    const { result } = renderHook(() => useApplyThemePreference());
    const isReadyAtOnce = result.current;

    // When the saved palette has been read
    await act(async () => {});

    // Then it is ready
    expect(isReadyAtOnce).toBe(false);
    expect(result.current).toBe(true);
  });

  it('lets the system decide while following the system appearance', async () => {
    // Given the app follows the system appearance
    await saveThemePreference('system');

    // When the app starts
    renderHook(() => useApplyThemePreference());

    // Then native controls follow the system
    expect(appliedAppearances.at(-1)).toBe('unspecified');
  });

  it('switches native controls to dark when a dark palette is picked', async () => {
    // Given a running app following the system appearance
    await saveThemePreference('system');
    renderHook(() => useApplyThemePreference());

    // When the user picks Dusk
    await act(() => saveThemePreference('dusk'));

    // Then native controls are told to render dark
    expect(appliedAppearances.at(-1)).toBe('dark');
  });
});
