import { Button, Host } from '@expo/ui';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

import { RemoteConnectModal } from './RemoteConnectModal';
import type { RemoteConnectionBase, RemoteSourceAdapter } from './remote-source.types';
import { useRemoteSource } from './use-remote-source';

type RemoteSourceSettingProps<C extends RemoteConnectionBase> = {
  readonly adapter: RemoteSourceAdapter<C>;
};

function triggerLabel(
  name: string,
  state: ReturnType<typeof useRemoteSource>['state'],
): string {
  if (state.status === 'checking') return 'Checking…';
  if (state.status === 'connected') return `${name} · ${state.trackCount} tracks`;
  return `Connect ${name}`;
}

export function RemoteSourceSetting<C extends RemoteConnectionBase>({
  adapter,
}: RemoteSourceSettingProps<C>) {
  const { state, connect, disconnect } = useRemoteSource(adapter);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleDisconnect = async () => {
    await disconnect();
    setIsModalOpen(false);
  };

  return (
    <ThemedView type="backgroundElement" style={styles.container}>
      <ThemedText type="smallBold">{adapter.name} server</ThemedText>

      <Host matchContents style={styles.trigger}>
        <Button
          variant="filled"
          disabled={state.status === 'checking'}
          onPress={() => setIsModalOpen(true)}
          label={triggerLabel(adapter.name, state)}
        />
      </Host>

      <RemoteConnectModal
        name={adapter.name}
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
  trigger: {
    alignSelf: 'flex-start',
    marginTop: Spacing.two,
  },
});
