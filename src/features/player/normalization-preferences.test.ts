import { afterAll, describe, expect, it } from 'bun:test';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();

const { getNormalizationEnabled, loadNormalizationEnabled, saveNormalizationEnabled } =
  await import('./normalization-preferences');

// The preference is shared by every file that runs later.
afterAll(() => saveNormalizationEnabled(true));

describe('normalization preference', () => {
  it('normalizes volume until the listener turns it off', async () => {
    // Given nothing has been saved

    // When the preference is loaded
    await loadNormalizationEnabled();

    // Then normalization is on
    expect(getNormalizationEnabled()).toBe(true);
  });

  it('remembers that normalization was turned off', async () => {
    // Given the listener turned normalization off
    await saveNormalizationEnabled(false);

    // When the preference is loaded again
    await loadNormalizationEnabled();

    // Then it stays off
    expect(getNormalizationEnabled()).toBe(false);
  });
});
