import { useCallback, useEffect, useState } from 'react';

import { authenticate, fetchAudioCount } from '@/lib/jellyfin';
import {
  clearConnection,
  loadConnection,
  saveConnection,
} from '@/lib/secure-credentials';

import { normalizeServerUrl } from '../jellyfin.service';
import type { JellyfinConnection, JellyfinCredentials, JellyfinState } from '../jellyfin.types';

type ConnectInput = {
  readonly serverUrl: string;
  readonly username: string;
  readonly password: string;
};

type ConnectResult = { ok: true } | { ok: false; error: string };

type UseJellyfin = {
  readonly state: JellyfinState;
  readonly connect: (input: ConnectInput) => Promise<ConnectResult>;
  readonly disconnect: () => Promise<void>;
};

function createDeviceId(): string {
  // ponytail: not crypto-grade; just a stable-enough device tag for Jellyfin.
  return `Musica-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useJellyfin(): UseJellyfin {
  const [state, setState] = useState<JellyfinState>({ status: 'checking' });

  const connect = useCallback(async (input: ConnectInput): Promise<ConnectResult> => {
    const credentials: JellyfinCredentials = {
      serverUrl: normalizeServerUrl(input.serverUrl),
      username: input.username,
      password: input.password,
    };
    const deviceId = createDeviceId();

    const auth = await authenticate(credentials, deviceId);
    if (!auth.ok) {
      return { ok: false, error: auth.error };
    }

    const connection: JellyfinConnection = {
      serverUrl: credentials.serverUrl,
      userId: auth.value.userId,
      token: auth.value.token,
      deviceId,
    };

    const count = await fetchAudioCount(connection);
    if (!count.ok) {
      return { ok: false, error: count.error };
    }

    await saveConnection(connection);
    setState({ status: 'connected', serverUrl: connection.serverUrl, trackCount: count.value });
    return { ok: true };
  }, []);

  const disconnect = useCallback(async () => {
    await clearConnection();
    setState({ status: 'disconnected' });
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const connection = await loadConnection();
      if (!active) {
        return;
      }
      if (connection === null) {
        setState({ status: 'disconnected' });
        return;
      }
      const count = await fetchAudioCount(connection);
      if (!active) {
        return;
      }
      setState(
        count.ok
          ? { status: 'connected', serverUrl: connection.serverUrl, trackCount: count.value }
          : { status: 'disconnected' },
      );
    })();
    return () => {
      active = false;
    };
  }, []);

  return { state, connect, disconnect };
}
