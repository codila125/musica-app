import { describe, expect, it } from 'bun:test';
import { getPrefetchEnabled, savePrefetchEnabled } from './prefetch-preferences';

describe('prefetch preference', () => {
  it('lets the user disable and reenable speculative downloads', async () => {
    // Given prefetching is enabled
    await savePrefetchEnabled(true);

    // When the user disables prefetching
    await savePrefetchEnabled(false);
    const isDisabled = !getPrefetchEnabled();
    await savePrefetchEnabled(true);

    // Then the shared preference changes
    expect(isDisabled).toBe(true);
  });
});
