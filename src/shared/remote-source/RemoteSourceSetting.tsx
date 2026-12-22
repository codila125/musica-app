import { type ReactElement, useState } from 'react';

import { Button } from '@/shared/components/Button';
import { SettingsRow } from '@/shared/components/SettingsCard';
import { SourceRadio, type SourceRadioSelection } from '@/shared/components/SourceRadio';
import { Spinner } from '@/shared/components/Spinner';
import { formatSongCount } from '@/shared/utils/format-song-count';

import { RemoteConnectPage } from './RemoteConnectPage';
import { RemoteServerSheet } from './RemoteServerSheet';
import type { RemoteConnectionBase, RemoteSourceAdapter } from './remote-source.contract';
import type { RemoteSourceState } from './remote-source.state';
import { useRemoteSource } from './use-remote-source';

type RemoteSourceSettingProps<C extends RemoteConnectionBase> = {
  readonly adapter: RemoteSourceAdapter<C>;
  /** What the service is, shown until it is connected. */
  readonly description: string;
  readonly selection: SourceRadioSelection;
};

type ConnectedServer = Extract<RemoteSourceState, { status: 'connected' }>;

/** One server in the Music source card: connect it, choose it, or open its details. */
export function RemoteSourceSetting<C extends RemoteConnectionBase>({
  adapter,
  description,
  selection,
}: RemoteSourceSettingProps<C>): ReactElement {
  const { state, connect, disconnect } = useRemoteSource(adapter);
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // Kept after disconnecting, so the sheet still has its words while it slides away.
  const [openedServer, setOpenedServer] = useState<ConnectedServer | null>(null);

  const handleOpenServer = (server: ConnectedServer): void => {
    setOpenedServer(server);
    setIsSheetOpen(true);
  };

  const handleDisconnect = async (): Promise<void> => {
    await disconnect();
    setIsSheetOpen(false);
  };

  return (
    <>
      <SettingsRow
        glyph="dns"
        title={adapter.name}
        detail={detailFor(state, description)}
        isSelected={selection.selected}
        onPress={state.status === 'connected' ? () => handleOpenServer(state) : undefined}
      >
        {state.status === 'checking' ? <Spinner /> : null}
        {state.status === 'connected' ? <SourceRadio label={adapter.name} {...selection} /> : null}
        {state.status === 'disconnected' ? (
          <Button
            size="small"
            label="Connect"
            accessibilityLabel={`Connect ${adapter.name}`}
            onPress={() => setIsConnectOpen(true)}
          />
        ) : null}
      </SettingsRow>
      <RemoteConnectPage
        name={adapter.name}
        isOpen={isConnectOpen}
        onClose={() => setIsConnectOpen(false)}
        onConnect={connect}
      />
      {openedServer ? (
        <RemoteServerSheet
          name={adapter.name}
          serverUrl={openedServer.serverUrl}
          trackCount={openedServer.trackCount}
          isOpen={isSheetOpen}
          onClose={() => setIsSheetOpen(false)}
          onDisconnect={handleDisconnect}
        />
      ) : null}
    </>
  );
}

function detailFor(state: RemoteSourceState, description: string): string {
  if (state.status === 'checking') return 'Checking…';
  if (state.status === 'connected') return `Connected · ${formatSongCount(state.trackCount)}`;
  return description;
}
