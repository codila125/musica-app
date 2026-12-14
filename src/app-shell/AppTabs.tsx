import { NativeTabs } from 'expo-router/native-tabs';
import type { ReactElement } from 'react';

import { useTheme } from '@/shared/hooks/use-theme';

export function AppTabs(): ReactElement {
  const colors = useTheme();

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      iconColor={{ selected: colors.accent }}
      labelStyle={{ selected: { color: colors.text } }}
      disableTransparentOnScrollEdge
    >
      <NativeTabs.Trigger name="(home)" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="offline" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Offline</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="arrow.down.circle" md="download_for_offline" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="playlists" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Playlists</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="music.note.list" md="queue_music" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
