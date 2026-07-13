import { Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { MusicSourceSetting } from '@/features/library/components/MusicSourceSetting';
import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { RemoteSourceSetting } from '@/shared/remote-source/RemoteSourceSetting';

export default function SettingsScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="title">Settings</ThemedText>
        {/* iOS music lives in MPMediaLibrary, not the Photos-backed media library
            expo-media-library reads — hide the control until that path exists. */}
        {Platform.OS !== 'ios' && <MusicSourceSetting />}
        <RemoteSourceSetting adapter={jellyfinAdapter} />
        <RemoteSourceSetting adapter={subsonicAdapter} />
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
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
  },
});
