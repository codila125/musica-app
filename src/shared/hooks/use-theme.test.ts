import { describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { PALETTES } from '@/shared/palettes';
import { saveThemePreference } from '@/shared/theme-preference.store';
import { usePalette, useTheme } from './use-theme';

describe('useTheme', () => {
  it('uses the colours of the palette the user picked', async () => {
    // Given the user picked Dusk
    await saveThemePreference('dusk');

    // When a component reads the theme
    const { result } = renderHook(() => useTheme());

    // Then it gets the Dusk colours
    expect(result.current).toBe(PALETTES.dusk.colors);
  });

  it('switches palettes live when the preference changes', async () => {
    // Given a component showing Night
    await saveThemePreference('night');
    const { result } = renderHook(() => usePalette());

    // When the user picks Sunset
    await act(() => saveThemePreference('sunset'));

    // Then the component now shows Sunset
    expect(result.current).toBe(PALETTES.sunset);
  });
});
