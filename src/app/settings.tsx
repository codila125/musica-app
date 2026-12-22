import { useIsFocused } from 'expo-router';
import type { ReactElement } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CacheSetting } from '@/features/settings/components/CacheSetting';
import { LocalMusicSourceSetting } from '@/features/settings/components/LocalMusicSourceSetting';
import { NormalizationSetting } from '@/features/settings/components/NormalizationSetting';
import { OnlineLyricsSetting } from '@/features/settings/components/OnlineLyricsSetting';
import { PrefetchSetting } from '@/features/settings/components/PrefetchSetting';
import { RemoteSourceSettings } from '@/features/settings/components/RemoteSourceSettings';
import { ThemeSetting } from '@/features/settings/components/ThemeSetting';
import { UsageSharingSetting } from '@/features/settings/components/UsageSharingSetting';
import { useMusicSourceSelection } from '@/features/settings/hooks/use-music-source-selection';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/shared/theme';

export default function SettingsScreen(): ReactElement {
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const sourceSelection = useMusicSourceSelection(isFocused);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <ScrollView
          testID="settings-scroll-view"
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            // Scrolls under the floating tab bar; the last card still clears it.
            { paddingBottom: insets.bottom + TabBarHeight + Spacing.four },
          ]}
        >
          <ThemedText type="title">Settings</ThemedText>
          <ThemeSetting />
          <LocalMusicSourceSetting isFocused={isFocused} selection={sourceSelection} />
          <CacheSetting />
          <PrefetchSetting />
          <NormalizationSetting />
          <OnlineLyricsSetting />
          <RemoteSourceSettings isFocused={isFocused} selection={sourceSelection} />
          <UsageSharingSetting />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.four,
    maxWidth: MaxContentWidth,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    gap: Spacing.four,
  },
});
