import { beforeEach, describe, expect, it } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

let storedSource: string | null = null;

await mockModuleForFile('expo-secure-store', () => ({
  getItemAsync: async (): Promise<string | null> => storedSource,
  setItemAsync: async (_key: string, value: string): Promise<void> => {
    storedSource = value;
  },
}));

const { loadActiveSource, saveActiveSource } = await import('./active-source.store');

beforeEach(() => {
  storedSource = null;
});

describe('active source store', () => {
  it('saves and loads a known source', async () => {
    // Given the local source is selected

    // When the source is saved and loaded
    await saveActiveSource('local');
    const source = await loadActiveSource();

    // Then the selected source is returned
    expect(source).toBe('local');
  });

  it('returns null for an unknown stored source', async () => {
    // Given an unsupported source was stored
    storedSource = 'unknown';

    // When the source is loaded
    const source = await loadActiveSource();

    // Then no source is selected
    expect(source).toBeNull();
  });

  it('returns null when no source is stored', async () => {
    // Given the store is empty

    // When the source is loaded
    const source = await loadActiveSource();

    // Then no source is selected
    expect(source).toBeNull();
  });
});
