import { useCallback, useEffect, useState } from 'react';

import { clearConnection, loadConnection, saveConnection } from '@/lib/secure-credentials';
import {
  notifySourceAvailabilityChanged,
  subscribeToSourceAvailability,
} from '@/shared/source-availability-events';

import { RemoteSourceMessage } from './messages';
import type {
  ReconnectOutcome,
  RemoteConnectionBase,
  RemoteCredentials,
  RemoteSourceAdapter,
} from './remote-source.contract';
import type { ConnectResult, RemoteSourceState } from './remote-source.state';

const RECONNECT_CACHE_TTL_MS = 30_000;

type ReconnectCacheEntry = {
  readonly expiresAt: number;
  readonly outcome: ReconnectOutcome;
};

const reconnectCache = new Map<string, ReconnectCacheEntry>();
const inFlightReconnections = new Map<string, Promise<ReconnectOutcome>>();
const reconnectGenerations = new Map<string, number>();

function connectionIdentity(connection: RemoteConnectionBase): string {
  const accountId =
    'userId' in connection
      ? connection.userId
      : 'username' in connection
        ? connection.username
        : '';
  return `${connection.serverUrl}:${typeof accountId === 'string' ? accountId : ''}`;
}

function reconnectKey(storageKey: string, connection: RemoteConnectionBase): string {
  return `${storageKey}:${connectionIdentity(connection)}`;
}

function cacheReconnectOutcome(
  storageKey: string,
  connection: RemoteConnectionBase,
  outcome: ReconnectOutcome,
): void {
  reconnectCache.set(reconnectKey(storageKey, connection), {
    expiresAt: Date.now() + RECONNECT_CACHE_TTL_MS,
    outcome,
  });
}

function invalidateReconnectCache(storageKey?: string): void {
  const cachedKeys = [...reconnectCache.keys(), ...inFlightReconnections.keys()];
  const keys = storageKey
    ? [storageKey]
    : [
        ...new Set([
          ...reconnectGenerations.keys(),
          ...cachedKeys.map((key) => key.slice(0, key.indexOf(':'))),
        ]),
      ];
  for (const key of keys) {
    reconnectGenerations.set(key, (reconnectGenerations.get(key) ?? 0) + 1);
    const prefix = `${key}:`;
    for (const cacheKey of reconnectCache.keys()) {
      if (cacheKey.startsWith(prefix)) reconnectCache.delete(cacheKey);
    }
    for (const cacheKey of inFlightReconnections.keys()) {
      if (cacheKey.startsWith(prefix)) inFlightReconnections.delete(cacheKey);
    }
  }
}

async function reconnectWithCache<C extends RemoteConnectionBase>(
  adapter: RemoteSourceAdapter<C>,
  connection: C,
): Promise<ReconnectOutcome> {
  const key = reconnectKey(adapter.storageKey, connection);
  const cached = reconnectCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.outcome;
  reconnectCache.delete(key);

  const pending = inFlightReconnections.get(key);
  if (pending) return pending;

  const generation = reconnectGenerations.get(adapter.storageKey) ?? 0;
  const request = Promise.resolve()
    .then(() => adapter.reconnect(connection))
    .catch((error: unknown): ReconnectOutcome => {
      console.warn(`Failed to restore ${adapter.name} connection`, error);
      return { ok: false };
    })
    .then((outcome) => {
      if ((reconnectGenerations.get(adapter.storageKey) ?? 0) === generation) {
        cacheReconnectOutcome(adapter.storageKey, connection, outcome);
      }
      return outcome;
    })
    .finally(() => {
      if (inFlightReconnections.get(key) === request) inFlightReconnections.delete(key);
    });
  inFlightReconnections.set(key, request);
  return request;
}

subscribeToSourceAvailability(() => invalidateReconnectCache());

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
        invalidateReconnectCache(adapter.storageKey);
        setState({
          status: 'connected',
          serverUrl: outcome.connection.serverUrl,
          trackCount: outcome.trackCount,
        });
        notifySourceAvailabilityChanged();
        cacheReconnectOutcome(adapter.storageKey, outcome.connection, {
          ok: true,
          trackCount: outcome.trackCount,
        });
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
      invalidateReconnectCache(adapter.storageKey);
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
        const outcome = await reconnectWithCache(adapter, connection);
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
