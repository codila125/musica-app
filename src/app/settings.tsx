import { useIsFocused } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import { MusicSourceSetting } from '@/features/library/components/MusicSourceSetting';
import { CacheSetting } from '@/features/settings/components/CacheSetting';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { RemoteSourceSetting } from '@/shared/remote-source/RemoteSourceSetting';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/shared/theme';

export default function SettingsScreen() {
  const isFocused = useIsFocused();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="title">Settings</ThemedText>
        {/* iOS music lives in MPMediaLibrary, not the Photos-backed media library
            expo-media-library reads — hide the control until that path exists. */}
        {isFocused && Platform.OS !== 'ios' && <MusicSourceSetting />}
        <CacheSetting />
        {isFocused && <RemoteSourceSetting adapter={jellyfinAdapter} />}
        {isFocused && <RemoteSourceSetting adapter={subsonicAdapter} />}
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
    paddingBottom: TabBarHeight + Spacing.three,
    maxWidth: MaxContentWidth,
  },
});
