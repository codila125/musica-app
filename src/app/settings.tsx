import { useIsFocused } from 'expo-router';
import type { ReactElement } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import { MusicSourceSetting } from '@/features/library/components/MusicSourceSetting';
import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import type { MusicSource } from '@/features/library/library.types';
import { CacheSetting } from '@/features/settings/components/CacheSetting';
import { NormalizationSetting } from '@/features/settings/components/NormalizationSetting';
import { PrefetchSetting } from '@/features/settings/components/PrefetchSetting';
import { ThemeSetting } from '@/features/settings/components/ThemeSetting';
import { UsageSharingSetting } from '@/features/settings/components/UsageSharingSetting';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import type { SourceRadioSelection } from '@/shared/components/SourceRadio';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { RemoteSourceSetting } from '@/shared/remote-source/RemoteSourceSetting';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/shared/theme';

export default function SettingsScreen(): ReactElement {
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { available, activeSource, selectSource } = useActiveMusicSource(isFocused);

  function sourceSelection(source: MusicSource): SourceRadioSelection {
    return {
      selected: activeSource === source,
      disabled: !available.includes(source),
      onPress: () => selectSource(source),
    };
  }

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
          {/* iOS music lives in MPMediaLibrary, not the Photos-backed media library
              expo-media-library reads — hide the control until that path exists. */}
          {isFocused && Platform.OS !== 'ios' ? (
            <MusicSourceSetting selection={sourceSelection('local')} />
          ) : null}
          <CacheSetting />
          <PrefetchSetting />
          <NormalizationSetting />
          {isFocused ? (
            <RemoteSourceSetting
              adapter={jellyfinAdapter}
              selection={sourceSelection('jellyfin')}
            />
          ) : null}
          {isFocused ? (
            <RemoteSourceSetting
              adapter={subsonicAdapter}
              selection={sourceSelection('subsonic')}
            />
          ) : null}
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
