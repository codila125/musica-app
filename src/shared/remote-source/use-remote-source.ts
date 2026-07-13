import { useCallback, useEffect, useState } from 'react';

import { clearConnection, loadConnection, saveConnection } from '@/lib/secure-credentials';

import type {
  ConnectResult,
  RemoteConnectionBase,
  RemoteCredentials,
  RemoteSourceAdapter,
  RemoteSourceState,
} from './remote-source.types';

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
      return { ok: true };
    },
    [adapter],
  );

  const disconnect = useCallback(async () => {
    await clearConnection(adapter.storageKey);
    setState({ status: 'disconnected' });
  }, [adapter]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const connection = await loadConnection<C>(adapter.storageKey);
      if (!active) {
        return;
      }
      if (connection === null) {
        setState({ status: 'disconnected' });
        return;
      }
      const outcome = await adapter.reconnect(connection);
      if (!active) {
        return;
      }
      setState(
        outcome.ok
          ? { status: 'connected', serverUrl: connection.serverUrl, trackCount: outcome.trackCount }
          : { status: 'disconnected' },
      );
    })();
    return () => {
      active = false;
    };
  }, [adapter]);

  return { state, connect, disconnect };
}
