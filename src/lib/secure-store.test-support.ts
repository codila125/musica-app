import { afterAll, beforeEach, mock } from 'bun:test';

/**
 * Backs expo-secure-store with an in-memory map for the calling test file. Bun keeps module mocks
 * for later files, so once this file is done the store goes back to empty, as in test/setup.ts.
 */
export function mockSecureStore(): void {
  const storedValues = new Map<string, string>();
  let isActive = true;

  mock.module('expo-secure-store', () => ({
    getItemAsync: async (key: string): Promise<string | null> =>
      isActive ? (storedValues.get(key) ?? null) : null,
    setItemAsync: async (key: string, value: string): Promise<void> => {
      if (isActive) storedValues.set(key, value);
    },
    deleteItemAsync: async (key: string): Promise<void> => {
      storedValues.delete(key);
    },
  }));

  beforeEach(() => {
    storedValues.clear();
  });

  afterAll(() => {
    isActive = false;
    storedValues.clear();
  });
}
