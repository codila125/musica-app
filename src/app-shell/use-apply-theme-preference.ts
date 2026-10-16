import { useEffect } from 'react';

import { setNativeAppearance } from '@/lib/appearance';
import { useThemePreference } from '@/shared/hooks/use-theme';
import { appearanceFor } from '@/shared/palettes';
import { loadThemePreference } from '@/shared/theme-preference.store';

/** Restores the saved palette and keeps native controls in the matching appearance. */
export function useApplyThemePreference(): void {
  const preference = useThemePreference();

  useEffect(() => {
    void loadThemePreference().catch((error: unknown) =>
      console.warn('Failed to load theme preference', error),
    );
  }, []);

  useEffect(() => {
    setNativeAppearance(appearanceFor(preference));
  }, [preference]);
}
