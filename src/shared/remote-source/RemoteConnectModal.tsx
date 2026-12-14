import type { ReactElement } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

import { RemoteConnectForm } from './RemoteConnectForm';
import { RemoteConnectionDetails } from './RemoteConnectionDetails';
import type { RemoteCredentials } from './remote-source.contract';
import type { ConnectResult } from './remote-source.state';

type RemoteConnectModalProps = {
  readonly name: string;
  readonly visible: boolean;
  readonly connectedServerUrl?: string;
  readonly onClose: () => void;
  readonly onConnect: (credentials: RemoteCredentials) => Promise<ConnectResult>;
  readonly onDisconnect: () => Promise<void>;
};

export function RemoteConnectModal({
  name,
  visible,
  connectedServerUrl,
  onClose,
  onConnect,
  onDisconnect,
}: RemoteConnectModalProps): ReactElement {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[styles.backdrop, { backgroundColor: theme.backdrop }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <ThemedView
            type="backgroundElement"
            style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.four }]}
          >
            <ThemedText type="subtitle" style={styles.title}>
              {name}
            </ThemedText>

            {connectedServerUrl ? (
              <RemoteConnectionDetails
                name={name}
                serverUrl={connectedServerUrl}
                onDisconnect={onDisconnect}
              />
            ) : (
              <RemoteConnectForm name={name} onConnect={onConnect} onConnected={onClose} />
            )}

            <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancel}>
              <ThemedText type="small" themeColor="textSecondary">
                Close
              </ThemedText>
            </Pressable>
          </ThemedView>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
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
  cancel: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
});
