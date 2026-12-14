import { createPersistedPreference } from '@/lib/persisted-preference';
import { parseThemePreference, type ThemePreference } from './palettes';

const themePreference = createPersistedPreference<ThemePreference>({
  key: 'app.theme',
  fallback: 'system',
  parse: parseThemePreference,
});

export const getThemePreference: () => ThemePreference = themePreference.get;
export const subscribeToThemePreference: (listener: () => void) => () => void =
  themePreference.subscribe;
export const loadThemePreference: () => Promise<void> = themePreference.load;
export const saveThemePreference: (value: ThemePreference) => Promise<void> = themePreference.save;
