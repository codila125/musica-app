import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useMusicLibrary } from '../hooks/use-music-library';

export function MusicSourceSetting() {
  const { state, requestAccess } = useMusicLibrary();
  const theme = useTheme();

  return (
    <ThemedView type="backgroundElement" style={styles.container}>
      <ThemedText type="smallBold">Local music</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Musica reads the audio already on this device.
      </ThemedText>

      {state.status === 'idle' && (
        <Pressable
          accessibilityRole="button"
          onPress={requestAccess}
          style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
        >
          <ThemedText type="smallBold">Grant access</ThemedText>
        </Pressable>
      )}

      {state.status === 'scanning' && <ActivityIndicator color={theme.text} />}

      {state.status === 'denied' && (
        <ThemedText type="small" themeColor="textSecondary">
          Access denied. Enable audio permission in system settings to continue.
        </ThemedText>
      )}

      {state.status === 'ready' && (
        <ThemedText type="small" themeColor="textSecondary">
          {state.tracks.length} tracks found.
        </ThemedText>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: Spacing.four,
  },
  button: {
    alignSelf: 'flex-start',
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
  },
});
