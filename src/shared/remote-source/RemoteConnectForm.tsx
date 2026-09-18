import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';
import { useTheme } from '@/shared/hooks/use-theme';

import type { RemoteCredentials } from './remote-source.contract';
import type { ConnectResult } from './remote-source.state';
import { REMOTE_SOURCE_STYLES } from './remote-source.styles';

type RemoteConnectFormProps = {
  readonly name: string;
  readonly onConnect: (credentials: RemoteCredentials) => Promise<ConnectResult>;
  readonly onConnected: () => void;
};

type SubmitState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'error'; message: string };

export function RemoteConnectForm({
  name,
  onConnect,
  onConnected,
}: RemoteConnectFormProps) {
  const theme = useTheme();
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' });

  const handleConnect = async () => {
    setSubmit({ status: 'submitting' });
    try {
      const result = await onConnect({ serverUrl, username, password });
      if (result.ok) {
        setPassword('');
        setSubmit({ status: 'idle' });
        onConnected();
        return;
      }
      setSubmit({ status: 'error', message: result.error });
    } catch (error) {
      console.warn(`Failed to connect to ${name}`, error);
      setSubmit({ status: 'error', message: 'Could not connect. Try again.' });
    }
  };

  const inputStyle = [
    styles.input,
    { color: theme.text, backgroundColor: theme.backgroundElement },
  ];

  return (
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
        style={[REMOTE_SOURCE_STYLES.button, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">
          {submit.status === 'submitting' ? 'Connecting…' : 'Connect'}
        </ThemedText>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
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
});
