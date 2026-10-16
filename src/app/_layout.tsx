import { ThemeProvider } from 'expo-router';

import { AppTabs } from '@/app-shell/AppTabs';
import { navigationThemeFor } from '@/app-shell/navigation-theme';
import { useApplyThemePreference } from '@/app-shell/use-apply-theme-preference';
import { PlayerProvider } from '@/features/player/player-provider';
import { usePalette } from '@/shared/hooks/use-theme';

export default function TabLayout() {
  useApplyThemePreference();
  const palette = usePalette();
  return (
    <ThemeProvider value={navigationThemeFor(palette)}>
      <PlayerProvider>
        <AppTabs />
      </PlayerProvider>
    </ThemeProvider>
  );
}
