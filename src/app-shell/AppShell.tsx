import { ThemeProvider, useSegments } from 'expo-router';
import { type ReactElement, useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';

import { AppTabs } from '@/app-shell/AppTabs';
import { DockProvider } from '@/app-shell/DockProvider';
import { navigationThemeFor } from '@/app-shell/navigation-theme';
import { useApplyThemePreference } from '@/app-shell/use-apply-theme-preference';
import { LaunchIntro } from '@/features/launch/LaunchIntro';
import { useLaunchStage } from '@/features/launch/use-launch-stage';
import { PlayerDock } from '@/features/player/components/PlayerDock';
import { PlayerProvider } from '@/features/player/player-provider';
import { ThemeReveal } from '@/features/settings/components/ThemeReveal';
import { UsageConsent } from '@/features/settings/components/UsageConsent';
import { usePalette } from '@/shared/hooks/use-theme';
import { AmbientMotionScope } from '@/shared/motion/ambient-motion';
import { NoticeHost } from '@/shared/overlays/NoticeHost';

export function AppShell(): ReactElement {
  const isThemeReady = useApplyThemePreference();
  const palette = usePalette();
  const [tab] = useSegments();
  const isPlayerHidden = tab === 'settings';
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const launch = useLaunchStage();
  return (
    <ThemeProvider value={navigationThemeFor(palette)}>
      <StatusBar barStyle={palette.scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <PlayerProvider>
        <DockProvider isPlayerHidden={isPlayerHidden}>
          {launch.stage === 'entering' ? null : (
            <>
              <View
                importantForAccessibility={isPlayerOpen ? 'no-hide-descendants' : 'auto'}
                style={[styles.pages, isPlayerOpen ? styles.covered : null]}
              >
                <AmbientMotionScope isSeen={!isPlayerOpen}>
                  <AppTabs isLaunchOver={launch.stage === 'played'} />
                </AmbientMotionScope>
              </View>
              <PlayerDock isMiniHidden={isPlayerHidden} onOpenChange={setIsPlayerOpen} />
              <NoticeHost />
              <UsageConsent />
            </>
          )}
          {/* Until then the native splash stays, or the launch would begin in another palette. */}
          {isThemeReady ? (
            <LaunchIntro stage={launch.stage} onEntered={launch.enter} onFinish={launch.finish} />
          ) : null}
          <ThemeReveal />
        </DockProvider>
      </PlayerProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  pages: {
    flex: 1,
  },
  /** Fully behind the player: not drawn at all, which halves the work of each frame. */
  covered: {
    opacity: 0,
  },
});
