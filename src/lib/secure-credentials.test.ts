import { beforeEach, describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

let storedValue: string | null = null;
let deletedKeys: string[] = [];

await mockModuleForFile('expo-secure-store', () => ({
  getItemAsync: async (): Promise<string | null> => storedValue,
  setItemAsync: async (_key: string, value: string): Promise<void> => {
    storedValue = value;
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    deletedKeys.push(key);
    storedValue = null;
  },
}));

const { clearConnection, loadConnection, saveConnection } = await import('./secure-credentials');

beforeEach(() => {
  storedValue = null;
  deletedKeys = [];
});

describe('secure credentials', () => {
  it('saves a connection as JSON', async () => {
    // Given a connection object
    const connection = { serverUrl: 'https://example.com', token: 'token-1' };

    // When the connection is saved
    await saveConnection('remote.connection', connection);

    // Then the serialized connection is stored
    expect(storedValue).toBe(JSON.stringify(connection));
  });

  it('returns null when no connection is stored', async () => {
    // Given an empty secure store

    // When a connection is loaded
    const connection = await loadConnection('remote.connection');

    // Then no connection is returned
    expect(connection).toBeNull();
  });

  it('loads a valid stored connection', async () => {
    // Given valid serialized connection data
    storedValue = JSON.stringify({ serverUrl: 'https://example.com', token: 'token-1' });

    // When a connection is loaded
    const connection = await loadConnection<{ serverUrl: string; token: string }>(
      'remote.connection',
    );

    // Then the connection is decoded
    expect(connection).toEqual({ serverUrl: 'https://example.com', token: 'token-1' });
  });

  it('deletes corrupt stored data and returns null', async () => {
    // Given invalid serialized connection data
    storedValue = '{not-json';

    // When a connection is loaded
    const connection = await loadConnection('remote.connection');

    // Then the corrupt entry is removed and no connection is returned
    expect(connection).toBeNull();
    expect(deletedKeys).toEqual(['remote.connection']);
  });

  it('clears a stored connection', async () => {
    // Given a stored connection
    storedValue = JSON.stringify({ serverUrl: 'https://example.com' });

    // When the connection is cleared
    await clearConnection('remote.connection');

    // Then the entry is deleted
    expect(storedValue).toBeNull();
    expect(deletedKeys).toEqual(['remote.connection']);
  });
});
