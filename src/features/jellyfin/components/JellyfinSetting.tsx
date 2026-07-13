import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useJellyfin } from '../hooks/use-jellyfin';
import { JellyfinConnectModal } from './JellyfinConnectModal';

export function JellyfinSetting() {
  const { state, connect, disconnect } = useJellyfin();
  const theme = useTheme();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleDisconnect = async () => {
    await disconnect();
    setIsModalOpen(false);
  };

  return (
    <ThemedView type="backgroundElement" style={styles.container}>
      <ThemedText type="smallBold">Jellyfin server</ThemedText>

      <Pressable
        accessibilityRole="button"
        disabled={state.status === 'checking'}
        onPress={() => setIsModalOpen(true)}
        style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
      >
        {state.status === 'checking' && <ActivityIndicator color={theme.text} />}
        {state.status === 'disconnected' && (
          <ThemedText type="smallBold">Connect Jellyfin</ThemedText>
        )}
        {state.status === 'connected' && (
          <ThemedText type="smallBold">Jellyfin · {state.trackCount} tracks</ThemedText>
        )}
      </Pressable>

      <JellyfinConnectModal
        visible={isModalOpen}
        connectedServerUrl={state.status === 'connected' ? state.serverUrl : undefined}
        onClose={() => setIsModalOpen(false)}
        onConnect={connect}
        onDisconnect={handleDisconnect}
      />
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
