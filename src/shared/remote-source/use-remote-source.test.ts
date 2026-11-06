import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';
import type {
  ConnectOutcome,
  ReconnectOutcome,
  RemoteCredentials,
  RemoteSourceAdapter,
} from './remote-source.contract';

type TestConnection = { readonly serverUrl: string; readonly session: string };

let storedConnection: TestConnection | null = null;
let loadError: Error | null = null;
let saveError: Error | null = null;
let clearError: Error | null = null;
let connectOutcome: ConnectOutcome<TestConnection> = {
  ok: false,
  error: 'Invalid credentials',
};
let connectError: Error | null = null;
let reconnectOutcome: ReconnectOutcome = { ok: false };
let reconnectError: Error | null = null;
let reconnectCount = 0;

await mockModuleForFile('@/lib/secure-credentials', () => ({
  loadConnection: async <C>(): Promise<C | null> => {
    if (loadError !== null) throw loadError;
    return storedConnection as C | null;
  },
  saveConnection: async <C>(_key: string, connection: C): Promise<void> => {
    if (saveError !== null) throw saveError;
    storedConnection = connection as TestConnection;
  },
  clearConnection: async (): Promise<void> => {
    if (clearError !== null) throw clearError;
    storedConnection = null;
  },
}));

const { useRemoteSource } = await import('./use-remote-source');

const CREDENTIALS: RemoteCredentials = {
  serverUrl: 'https://example.com',
  username: 'ana',
  password: 'secret',
};

const adapter: RemoteSourceAdapter<TestConnection> = {
  name: 'Test server',
  storageKey: 'test.connection',
  connect: async () => {
    if (connectError !== null) throw connectError;
    return connectOutcome;
  },
  reconnect: async () => {
    reconnectCount += 1;
    if (reconnectError !== null) throw reconnectError;
    return reconnectOutcome;
  },
  fetchTracks: async () => [],
};

beforeEach(() => {
  notifySourceAvailabilityChanged();
  storedConnection = null;
  loadError = null;
  saveError = null;
  clearError = null;
  connectOutcome = { ok: false, error: 'Invalid credentials' };
  connectError = null;
  reconnectOutcome = { ok: false };
  reconnectError = null;
  reconnectCount = 0;
});

afterEach(() => {
  storedConnection = null;
  notifySourceAvailabilityChanged();
});

describe('useRemoteSource', () => {
  it('starts disconnected when no saved connection exists', async () => {
    // Given no saved connection

    // When the hook restores its state
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));

    // Then the source is disconnected
    expect(result.current.state).toEqual({ status: 'disconnected' });
  });

  it('restores a connected state when reconnect succeeds', async () => {
    // Given a saved connection whose session is valid
    storedConnection = { serverUrl: 'https://example.com', session: 'session-1' };
    reconnectOutcome = { ok: true, trackCount: 12 };

    // When the hook restores its state
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state.status).toBe('connected'));

    // Then the saved source is connected with its current count
    expect(result.current.state).toEqual({
      status: 'connected',
      serverUrl: 'https://example.com',
      trackCount: 12,
    });
  });

  it('reuses a recent successful reconnect result after settings remounts', async () => {
    // Given a saved connection that has just been checked
    storedConnection = { serverUrl: 'https://example.com', session: 'session-1' };
    reconnectOutcome = { ok: true, trackCount: 12 };

    // When settings unmounts and remounts before the cache expires
    const firstScreen = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(firstScreen.result.current.state.status).toBe('connected'));
    firstScreen.unmount();
    const secondScreen = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(secondScreen.result.current.state.status).toBe('connected'));

    // Then the remote server is checked only once
    expect(reconnectCount).toBe(1);
  });

  it('reuses a recent failed reconnect result while a server is unavailable', async () => {
    // Given a saved connection whose server check fails
    storedConnection = { serverUrl: 'https://example.com', session: 'session-1' };
    reconnectOutcome = { ok: false };

    // When settings remounts before the failure cache expires
    const firstScreen = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(firstScreen.result.current.state.status).toBe('disconnected'));
    firstScreen.unmount();
    const secondScreen = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(secondScreen.result.current.state.status).toBe('disconnected'));

    // Then remounting does not retry the unavailable server immediately
    expect(reconnectCount).toBe(1);
  });

  it('checks the server again after the reconnect cache expires', async () => {
    // Given a successful check cached at a controlled time
    const now = spyOn(Date, 'now').mockReturnValue(0);
    storedConnection = { serverUrl: 'https://example.com', session: 'session-1' };
    reconnectOutcome = { ok: true, trackCount: 12 };
    try {
      const firstScreen = renderHook(() => useRemoteSource(adapter));
      await waitFor(() => expect(firstScreen.result.current.state.status).toBe('connected'));
      firstScreen.unmount();

      // When the cache expires and settings opens again
      now.mockReturnValue(30_001);
      const secondScreen = renderHook(() => useRemoteSource(adapter));
      await waitFor(() => expect(secondScreen.result.current.state.status).toBe('connected'));

      // Then the server status is checked again
      expect(reconnectCount).toBe(2);
    } finally {
      now.mockRestore();
    }
  });

  it('stays disconnected when reconnect reports failure', async () => {
    // Given a saved connection whose session is invalid
    storedConnection = { serverUrl: 'https://example.com', session: 'session-1' };
    reconnectOutcome = { ok: false };

    // When the hook restores its state
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));

    // Then the source remains disconnected
    expect(result.current.state).toEqual({ status: 'disconnected' });
  });

  it('returns a connection error without saving when connect is rejected', async () => {
    // Given the adapter rejects the supplied credentials
    connectOutcome = { ok: false, error: 'Wrong credentials' };

    // When the caller connects
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));
    let outcome: Awaited<ReturnType<typeof result.current.connect>> | undefined;
    await act(async () => {
      outcome = await result.current.connect(CREDENTIALS);
    });

    // Then the adapter error is returned and nothing is saved
    expect(outcome).toEqual({ ok: false, error: 'Wrong credentials' });
    expect(storedConnection).toBeNull();
  });

  it('saves and exposes a successful connection', async () => {
    // Given the adapter accepts the credentials
    connectOutcome = {
      ok: true,
      connection: { serverUrl: 'https://example.com', session: 'session-2' },
      trackCount: 24,
    };

    // When the caller connects
    const { result, unmount } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));
    let outcome: Awaited<ReturnType<typeof result.current.connect>> | undefined;
    await act(async () => {
      outcome = await result.current.connect(CREDENTIALS);
    });

    // Then the connection is saved and exposed
    expect(outcome).toEqual({ ok: true });
    expect(storedConnection).toEqual({ serverUrl: 'https://example.com', session: 'session-2' });
    expect(result.current.state).toEqual({
      status: 'connected',
      serverUrl: 'https://example.com',
      trackCount: 24,
    });

    // When settings remounts immediately after connecting
    unmount();
    const reopenedScreen = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(reopenedScreen.result.current.state.status).toBe('connected'));

    // Then the successful connection response supplies the displayed status
    expect(reconnectCount).toBe(0);
  });

  it('returns an unreachable error when connect throws', async () => {
    // Given the adapter throws during connect
    connectError = new Error('network down');

    // When the caller connects
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));
    let outcome: Awaited<ReturnType<typeof result.current.connect>> | undefined;
    await act(async () => {
      outcome = await result.current.connect(CREDENTIALS);
    });

    // Then the shared unreachable error is returned
    expect(outcome).toEqual({
      ok: false,
      error: 'Could not reach the server. Check the URL and your network.',
    });
    expect(result.current.state).toEqual({ status: 'disconnected' });
  });

  it('returns an unreachable error when saving a connection fails', async () => {
    // Given saving the accepted connection fails
    connectOutcome = {
      ok: true,
      connection: { serverUrl: 'https://example.com', session: 'session-3' },
      trackCount: 24,
    };
    saveError = new Error('storage failed');

    // When the caller connects
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));
    let outcome: Awaited<ReturnType<typeof result.current.connect>> | undefined;
    await act(async () => {
      outcome = await result.current.connect(CREDENTIALS);
    });

    // Then the storage failure is returned as an unreachable error
    expect(outcome).toEqual({
      ok: false,
      error: 'Could not reach the server. Check the URL and your network.',
    });
    expect(result.current.state).toEqual({ status: 'disconnected' });
  });

  it('disconnects and clears the saved connection', async () => {
    // Given a connected source
    storedConnection = { serverUrl: 'https://example.com', session: 'session-1' };
    reconnectOutcome = { ok: true, trackCount: 12 };
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state.status).toBe('connected'));

    // When the caller disconnects
    await act(async () => {
      await result.current.disconnect();
    });

    // Then the source is disconnected and the saved connection is gone
    expect(result.current.state).toEqual({ status: 'disconnected' });
    expect(storedConnection).toBeNull();
  });

  it('throws a user-facing error when disconnect fails', async () => {
    // Given clearing the saved connection fails
    clearError = new Error('storage failed');

    // When the caller disconnects
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));
    let error: unknown;
    await act(async () => {
      try {
        await result.current.disconnect();
      } catch (caught) {
        error = caught;
      }
    });

    // Then the disconnect error is raised
    expect(error).toEqual(new Error('Could not disconnect. Try again.'));
  });

  it('falls back to disconnected when restoring the saved connection throws', async () => {
    // Given loading the saved connection fails
    loadError = new Error('storage failed');

    // When the hook restores its state
    const { result } = renderHook(() => useRemoteSource(adapter));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'disconnected' }));

    // Then the source is safely shown as disconnected
    expect(result.current.state).toEqual({ status: 'disconnected' });
  });
});
