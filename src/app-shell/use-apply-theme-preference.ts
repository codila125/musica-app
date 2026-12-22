import { useEffect, useState } from 'react';

import { setNativeAppearance } from '@/lib/appearance';
import { useThemePreference } from '@/shared/hooks/use-theme';
import { appearanceFor } from '@/shared/palettes';
import { loadThemePreference } from '@/shared/theme-preference.store';

/**
 * Restores the saved palette and keeps native controls in the matching appearance.
 * Returns whether the saved palette is known yet.
 */
export function useApplyThemePreference(): boolean {
  const [isReady, setIsReady] = useState(false);
  const preference = useThemePreference();

  useEffect(() => {
    void loadThemePreference()
      .catch((error: unknown) => console.warn('Failed to load theme preference', error))
      .finally(() => setIsReady(true));
  }, []);

  useEffect(() => {
    setNativeAppearance(appearanceFor(preference));
  }, [preference]);

  return isReady;
}
