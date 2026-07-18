import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { ConnectResult, RemoteCredentials } from './remote-source.types';

type RemoteConnectModalProps = {
  readonly name: string;
  readonly visible: boolean;
  readonly connectedServerUrl?: string;
  readonly onClose: () => void;
  readonly onConnect: (credentials: RemoteCredentials) => Promise<ConnectResult>;
  readonly onDisconnect: () => Promise<void>;
};

type SubmitState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'error'; message: string };

export function RemoteConnectModal({
  name,
  visible,
  connectedServerUrl,
  onClose,
  onConnect,
  onDisconnect,
}: RemoteConnectModalProps) {
  const theme = useTheme();
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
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
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ThemedView type="backgroundElement" style={styles.sheet}>
          <ThemedText type="subtitle" style={styles.title}>
            {name}
          </ThemedText>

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
              <View style={styles.passwordRow}>
                <TextInput
                  style={[inputStyle, styles.passwordInput]}
                  placeholder="Password"
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry={!isPasswordVisible}
                  value={password}
                  onChangeText={setPassword}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setIsPasswordVisible((current) => !current)}
                  style={styles.reveal}
                >
                  <ThemedText type="small" themeColor="textSecondary">
                    {isPasswordVisible ? 'Hide' : 'Show'}
                  </ThemedText>
                </Pressable>
              </View>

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
      </KeyboardAvoidingView>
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
  title: {
    textAlign: 'center',
  },
  input: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  passwordInput: {
    flex: 1,
  },
  reveal: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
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
