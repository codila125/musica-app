import { Button } from '@expo/ui';
import { type ReactElement, useState } from 'react';
import { SourceRadio, type SourceRadioSelection } from '@/shared/components/SourceRadio';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { SETTINGS_STYLES } from '@/shared/settings-styles';
import { RemoteConnectModal } from './RemoteConnectModal';
import type { RemoteConnectionBase, RemoteSourceAdapter } from './remote-source.contract';
import { useRemoteSource } from './use-remote-source';

type RemoteSourceSettingProps<C extends RemoteConnectionBase> = {
  readonly adapter: RemoteSourceAdapter<C>;
  readonly selection?: SourceRadioSelection;
};

function triggerLabel(name: string, state: ReturnType<typeof useRemoteSource>['state']): string {
  if (state.status === 'checking') return 'Checking…';
  if (state.status === 'connected') return `${name} · ${state.trackCount} tracks`;
  return `Connect ${name}`;
}

export function RemoteSourceSetting<C extends RemoteConnectionBase>({
  adapter,
  selection,
}: RemoteSourceSettingProps<C>): ReactElement {
  const { state, connect, disconnect } = useRemoteSource(adapter);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const sourceSelection = selection
    ? { ...selection, disabled: selection.disabled || state.status !== 'connected' }
    : null;

  const handleDisconnect = async () => {
    await disconnect();
    setIsModalOpen(false);
  };

  return (
    <ThemedView type="backgroundElement" style={SETTINGS_STYLES.card}>
      {sourceSelection ? (
        <SourceRadio label={adapter.name} {...sourceSelection} />
      ) : (
        <ThemedText type="smallBold">{adapter.name} server</ThemedText>
      )}

      <ThemedHost matchContents style={SETTINGS_STYLES.action}>
        <Button
          variant="filled"
          disabled={state.status === 'checking'}
          onPress={() => setIsModalOpen(true)}
          label={triggerLabel(adapter.name, state)}
        />
      </ThemedHost>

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
