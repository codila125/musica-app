import { createPersistedPreference } from '@/lib/persisted-preference';
import { parseThemePreference, type ThemePreference } from './palettes';

const themePreference = createPersistedPreference<ThemePreference>({
  key: 'app.theme',
  fallback: 'system',
  parse: parseThemePreference,
});

export const getThemePreference = themePreference.get;
export const subscribeToThemePreference = themePreference.subscribe;
export const loadThemePreference = themePreference.load;
export const saveThemePreference = themePreference.save;
