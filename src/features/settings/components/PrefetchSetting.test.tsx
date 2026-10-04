import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getPrefetchEnabled, savePrefetchEnabled } from '@/features/player/prefetch-preferences';
import { PrefetchSetting } from './PrefetchSetting';

describe('prefetch settings', () => {
  it('turns off speculative downloads from Settings', async () => {
    // Given prefetch is enabled
    await savePrefetchEnabled(true);
    const { unmount } = render(<PrefetchSetting />);

    // When the user disables prefetch
    fireEvent.click(screen.getByText('Turn prefetch off'));
    await waitFor(() => expect(screen.getByText('Turn prefetch on')).toBeTruthy());
    const isEnabled = getPrefetchEnabled();
    unmount();
    await savePrefetchEnabled(true);

    // Then the shared playback policy is disabled
    expect(isEnabled).toBe(false);
  });
});
