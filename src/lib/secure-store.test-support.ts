import { beforeEach } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

/** Backs expo-secure-store with an in-memory map, emptied before each test of the calling file. */
export async function mockSecureStore(): Promise<void> {
  const storedValues = new Map<string, string>();

  await mockModuleForFile('expo-secure-store', () => ({
    getItem: (key: string): string | null => storedValues.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      storedValues.set(key, value);
    },
    getItemAsync: async (key: string): Promise<string | null> => storedValues.get(key) ?? null,
    setItemAsync: async (key: string, value: string): Promise<void> => {
      storedValues.set(key, value);
    },
    deleteItemAsync: async (key: string): Promise<void> => {
      storedValues.delete(key);
    },
  }));

  beforeEach(() => {
    storedValues.clear();
  });
}
