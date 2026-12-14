import { type ReactElement, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedTextInput } from '@/shared/components/ThemedTextInput';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

import { isLocalServerUrl } from './is-local-host';
import { RemoteSourceMessage } from './messages';
import { validateServerUrl } from './normalize-url';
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
  | { status: 'confirmingInsecure'; serverUrl: string }
  | { status: 'submitting' }
  | { status: 'error'; message: string };

function connectLabel(submit: SubmitState): string {
  if (submit.status === 'submitting') return 'Connecting…';
  if (submit.status === 'confirmingInsecure') return 'Connect anyway';
  return 'Connect';
}

export function RemoteConnectForm({
  name,
  onConnect,
  onConnected,
}: RemoteConnectFormProps): ReactElement {
  const theme = useTheme();
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' });

  const connectTo = async (validatedUrl: string) => {
    setSubmit({ status: 'submitting' });
    try {
      const result = await onConnect({ serverUrl: validatedUrl, username, password });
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

  const handlePressConnect = () => {
    const validation = validateServerUrl(serverUrl);
    if (validation.status === 'invalid') {
      setSubmit({ status: 'error', message: validation.reason });
      return;
    }
    if (validation.url.startsWith('http:') && !isLocalServerUrl(validation.url)) {
      setSubmit({ status: 'confirmingInsecure', serverUrl: validation.url });
      return;
    }
    void connectTo(validation.url);
  };

  const handleChangeServerUrl = (text: string) => {
    setServerUrl(text);
    if (submit.status === 'confirmingInsecure') setSubmit({ status: 'idle' });
  };

  const inputStyle = [styles.input, { backgroundColor: theme.backgroundElement }];

  return (
    <>
      <ThemedTextInput
        style={inputStyle}
        placeholder="Server URL"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        value={serverUrl}
        onChangeText={handleChangeServerUrl}
      />
      <ThemedTextInput
        style={inputStyle}
        placeholder="Username"
        autoCapitalize="none"
        autoCorrect={false}
        value={username}
        onChangeText={setUsername}
      />
      <View style={styles.passwordRow}>
        <ThemedTextInput
          style={[inputStyle, styles.passwordInput]}
          placeholder="Password"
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

      {submit.status === 'confirmingInsecure' && (
        <ThemedText type="small" themeColor="textSecondary">
          {RemoteSourceMessage.insecureHttp}
        </ThemedText>
      )}

      <Pressable
        accessibilityRole="button"
        disabled={submit.status === 'submitting'}
        onPress={
          submit.status === 'confirmingInsecure'
            ? () => void connectTo(submit.serverUrl)
            : handlePressConnect
        }
        style={[REMOTE_SOURCE_STYLES.button, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">{connectLabel(submit)}</ThemedText>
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
