import { useCallback, useEffect, useState } from 'react';

import { clearConnection, loadConnection, saveConnection } from '@/lib/secure-credentials';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';

import { RemoteSourceMessage } from './messages';
import type {
  RemoteConnectionBase,
  RemoteCredentials,
  RemoteSourceAdapter,
} from './remote-source.contract';
import type { ConnectResult, RemoteSourceState } from './remote-source.state';

type UseRemoteSource = {
  readonly state: RemoteSourceState;
  readonly connect: (credentials: RemoteCredentials) => Promise<ConnectResult>;
  readonly disconnect: () => Promise<void>;
};

export function useRemoteSource<C extends RemoteConnectionBase>(
  adapter: RemoteSourceAdapter<C>,
): UseRemoteSource {
  const [state, setState] = useState<RemoteSourceState>({ status: 'checking' });

  const connect = useCallback(
    async (credentials: RemoteCredentials): Promise<ConnectResult> => {
      try {
        const outcome = await adapter.connect(credentials);
        if (!outcome.ok) {
          return { ok: false, error: outcome.error };
        }
        await saveConnection(adapter.storageKey, outcome.connection);
        setState({
          status: 'connected',
          serverUrl: outcome.connection.serverUrl,
          trackCount: outcome.trackCount,
        });
        notifySourceAvailabilityChanged();
        return { ok: true };
      } catch (error) {
        console.warn(`Failed to connect to ${adapter.name}`, error);
        setState({ status: 'disconnected' });
        return { ok: false, error: RemoteSourceMessage.unreachable };
      }
    },
    [adapter],
  );

  const disconnect = useCallback(async () => {
    try {
      await clearConnection(adapter.storageKey);
      setState({ status: 'disconnected' });
      notifySourceAvailabilityChanged();
    } catch (error) {
      console.warn(`Failed to disconnect from ${adapter.name}`, error);
      throw new Error('Could not disconnect. Try again.');
    }
  }, [adapter]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const connection = await loadConnection<C>(adapter.storageKey);
        if (!active) return;
        if (connection === null) {
          setState({ status: 'disconnected' });
          return;
        }
        const outcome = await adapter.reconnect(connection);
        if (!active) return;
        setState(
          outcome.ok
            ? {
                status: 'connected',
                serverUrl: connection.serverUrl,
                trackCount: outcome.trackCount,
              }
            : { status: 'disconnected' },
        );
      } catch (error) {
        console.warn(`Failed to restore ${adapter.name} connection`, error);
        if (active) setState({ status: 'disconnected' });
      }
    })();
    return () => {
      active = false;
    };
  }, [adapter]);

  return { state, connect, disconnect };
}
