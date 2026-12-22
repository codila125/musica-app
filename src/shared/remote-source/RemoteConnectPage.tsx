import { type ReactElement, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrainedText } from '@/shared/components/GrainedText';
import { BackHeader } from '@/shared/components/PageHeader';
import { Surface } from '@/shared/components/Surface';
import { useTheme } from '@/shared/hooks/use-theme';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { PAGE_MARGIN } from '@/shared/theme';

import { ConnectBackdrop } from './ConnectBackdrop';
import { connectSplitFor } from './connect-layout';
import { RemoteConnectForm } from './RemoteConnectForm';
import type { RemoteCredentials } from './remote-source.contract';
import type { ConnectResult } from './remote-source.state';

type RemoteConnectPageProps = {
  readonly name: string;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onConnect: (credentials: RemoteCredentials) => Promise<ConnectResult>;
};

/** A page of its own over the app, so the nav and player make room for the keyboard. */
export function RemoteConnectPage({
  name,
  isOpen,
  onClose,
  onConnect,
}: RemoteConnectPageProps): ReactElement {
  const title = `Connect to ${name}`;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const isMotionReduced = useReducedMotion();
  const split = useWindowLayout().windowClass === 'phone' ? null : connectSplitFor(window);
  const [formHeight, setFormHeight] = useState(0);

  return (
    <Modal
      visible={isOpen}
      animationType={isMotionReduced ? 'fade' : 'slide'}
      backdropColor={theme.background}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Surface material="cloth" style={styles.page}>
        <ConnectBackdrop formHeight={formHeight} split={split} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.page}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              { paddingBottom: insets.bottom + PAGE_MARGIN },
              split ? styles.beside : null,
            ]}
          >
            <View
              onLayout={(event) => setFormHeight(event.nativeEvent.layout.height)}
              style={split ? { marginLeft: split.formLeft, width: split.formWidth } : null}
            >
              <BackHeader onBack={onClose} />
              <View style={styles.content}>
                <GrainedText type="title" accessibilityRole="header">
                  {title}
                </GrainedText>
                <RemoteConnectForm name={name} onConnect={onConnect} onConnected={onClose} />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Surface>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  beside: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    paddingTop: 10,
    paddingHorizontal: PAGE_MARGIN,
  },
});
