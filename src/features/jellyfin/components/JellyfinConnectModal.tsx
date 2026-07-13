import { useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ConnectResult = { ok: true } | { ok: false; error: string };

type JellyfinConnectModalProps = {
  readonly visible: boolean;
  readonly connectedServerUrl?: string;
  readonly onClose: () => void;
  readonly onConnect: (input: {
    serverUrl: string;
    username: string;
    password: string;
  }) => Promise<ConnectResult>;
  readonly onDisconnect: () => Promise<void>;
};

type SubmitState = { status: 'idle' } | { status: 'submitting' } | { status: 'error'; message: string };

export function JellyfinConnectModal({
  visible,
  connectedServerUrl,
  onClose,
  onConnect,
  onDisconnect,
}: JellyfinConnectModalProps) {
  const theme = useTheme();
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' });

  const handleConnect = async () => {
    setSubmit({ status: 'submitting' });
    const result = await onConnect({ serverUrl, username, password });
    if (result.ok) {
      setPassword('');
      setSubmit({ status: 'idle' });
      onClose();
      return;
    }
    setSubmit({ status: 'error', message: result.error });
  };

  const inputStyle = [
    styles.input,
    { color: theme.text, backgroundColor: theme.backgroundElement },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <ThemedView style={styles.backdrop}>
        <ThemedView type="backgroundElement" style={styles.sheet}>
          <ThemedText type="subtitle">Jellyfin</ThemedText>

          {connectedServerUrl ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                Connected to {connectedServerUrl}
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                onPress={onDisconnect}
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
              >
                <ThemedText type="smallBold">Disconnect</ThemedText>
              </Pressable>
            </>
          ) : (
            <>
              <TextInput
                style={inputStyle}
                placeholder="Server URL"
                placeholderTextColor={theme.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                value={serverUrl}
                onChangeText={setServerUrl}
              />
              <TextInput
                style={inputStyle}
                placeholder="Username"
                placeholderTextColor={theme.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                value={username}
                onChangeText={setUsername}
              />
              <TextInput
                style={inputStyle}
                placeholder="Password"
                placeholderTextColor={theme.textSecondary}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />

              {submit.status === 'error' && (
                <ThemedText type="small" themeColor="textSecondary">
                  {submit.message}
                </ThemedText>
              )}

              <Pressable
                accessibilityRole="button"
                disabled={submit.status === 'submitting'}
                onPress={handleConnect}
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
              >
                <ThemedText type="smallBold">
                  {submit.status === 'submitting' ? 'Connecting…' : 'Connect'}
                </ThemedText>
              </Pressable>
            </>
          )}

          <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancel}>
            <ThemedText type="small" themeColor="textSecondary">
              Close
            </ThemedText>
          </Pressable>
        </ThemedView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    gap: Spacing.three,
    padding: Spacing.four,
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
  },
  input: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  button: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
  },
  cancel: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
});
