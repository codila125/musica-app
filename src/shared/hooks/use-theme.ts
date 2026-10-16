import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

import { type Palette, resolvePalette, type ThemePreference } from '@/shared/palettes';
import { getThemePreference, subscribeToThemePreference } from '@/shared/theme-preference.store';

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribeToThemePreference, getThemePreference, getThemePreference);
}

export function usePalette(): Palette {
  return resolvePalette(useThemePreference(), useColorScheme());
}

export function useTheme(): Palette['colors'] {
  return usePalette().colors;
}
