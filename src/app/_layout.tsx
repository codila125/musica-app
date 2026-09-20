import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import { AppTabs } from '@/app-shell/AppTabs';
import { PlayerProvider } from '@/features/player/player-provider';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <PlayerProvider>
        <AppTabs />
      </PlayerProvider>
    </ThemeProvider>
  );
}
