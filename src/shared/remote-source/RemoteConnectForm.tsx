import { type ReactElement, useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { Button } from '@/shared/components/Button';
import { TextField } from '@/shared/components/TextField';
import { ThemedText } from '@/shared/components/ThemedText';
import { NoticeCard } from '@/shared/overlays/NoticeCard';

import { isLocalServerUrl } from './is-local-host';
import { RemoteSourceMessage } from './messages';
import { validateServerUrl } from './normalize-url';
import type { RemoteCredentials } from './remote-source.contract';
import type { ConnectResult } from './remote-source.state';

type RemoteConnectFormProps = {
  readonly name: string;
  readonly onConnect: (credentials: RemoteCredentials) => Promise<ConnectResult>;
  readonly onConnected: () => void;
};

type Problem = { readonly title: string; readonly message?: string };

type SubmitState =
  | { status: 'idle' }
  | { status: 'confirmingInsecure'; serverUrl: string }
  | { status: 'submitting' }
  | { status: 'error'; problem: Problem };

const CONNECT_LABELS: Readonly<Record<SubmitState['status'], string>> = {
  idle: 'Connect',
  confirmingInsecure: 'Connect anyway',
  submitting: 'Connecting…',
  error: 'Try again',
};

/** The first sentence says what happened, the rest what to do about it. */
function problemFrom(error: string): Problem {
  const sentenceEnd = error.indexOf('. ');
  if (sentenceEnd < 0) return { title: 'Couldn’t connect', message: error };
  return { title: error.slice(0, sentenceEnd), message: error.slice(sentenceEnd + 2) };
}

export function RemoteConnectForm({
  name,
  onConnect,
  onConnected,
}: RemoteConnectFormProps): ReactElement {
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' });
  const usernameField = useRef<TextInputInstance>(null);
  const passwordField = useRef<TextInputInstance>(null);

  const connectTo = async (validatedUrl: string): Promise<void> => {
    setSubmit({ status: 'submitting' });
    try {
      const result = await onConnect({ serverUrl: validatedUrl, username, password });
      if (result.ok) {
        setPassword('');
        setSubmit({ status: 'idle' });
        onConnected();
        return;
      }
      setSubmit({ status: 'error', problem: problemFrom(result.error) });
    } catch (error) {
      console.warn(`Failed to connect to ${name}`, error);
      setSubmit({ status: 'error', problem: problemFrom('Could not connect. Try again.') });
    }
  };

  const handleSubmit = (): void => {
    if (submit.status === 'submitting') return;
    if (submit.status === 'confirmingInsecure') {
      void connectTo(submit.serverUrl);
      return;
    }
    const validation = validateServerUrl(serverUrl);
    if (validation.status === 'invalid') {
      setSubmit({
        status: 'error',
        problem: { title: 'Check the server address', message: validation.reason },
      });
      return;
    }
    if (validation.url.startsWith('http:') && !isLocalServerUrl(validation.url)) {
      setSubmit({ status: 'confirmingInsecure', serverUrl: validation.url });
      return;
    }
    void connectTo(validation.url);
  };

  const handleChangeServerUrl = (text: string): void => {
    setServerUrl(text);
    if (submit.status === 'confirmingInsecure') setSubmit({ status: 'idle' });
  };

  return (
    <View>
      <ConnectNotice submit={submit} />
      <View style={styles.fields}>
        <TextField
          label="Server address"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => usernameField.current?.focus()}
          value={serverUrl}
          onChangeText={handleChangeServerUrl}
        />
        <TextField
          ref={usernameField}
          label="Username"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordField.current?.focus()}
          value={username}
          onChangeText={setUsername}
        />
        <TextField
          ref={passwordField}
          label="Password"
          isPassword
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
          value={password}
          onChangeText={setPassword}
        />
      </View>
      <Button
        label={CONNECT_LABELS[submit.status]}
        variant="primary"
        size="large"
        isBusy={submit.status === 'submitting'}
        onPress={handleSubmit}
        style={styles.submit}
      />
    </View>
  );
}

/** What the listener should know before pressing the button: a problem, or how the password is used. */
function ConnectNotice({ submit }: { readonly submit: SubmitState }): ReactElement {
  if (submit.status === 'error') {
    return <NoticeCard glyph="error" {...submit.problem} style={styles.notice} />;
  }
  if (submit.status === 'confirmingInsecure') {
    return (
      <NoticeCard glyph="lock-open" {...RemoteSourceMessage.insecureHttp} style={styles.notice} />
    );
  }
  return (
    <ThemedText type="lead" themeColor="textSecondary" style={styles.promise}>
      Your password is used once to sign in and never saved.
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  notice: {
    marginTop: 20,
    marginBottom: 14,
  },
  promise: {
    marginTop: 8,
    marginBottom: 24,
    fontSize: 16,
  },
  fields: {
    gap: 12,
  },
  submit: {
    marginTop: 22,
  },
});
