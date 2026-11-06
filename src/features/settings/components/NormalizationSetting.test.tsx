import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  getNormalizationEnabled,
  saveNormalizationEnabled,
} from '@/features/player/normalization-preferences';
import { NormalizationSetting } from './NormalizationSetting';

describe('normalization settings', () => {
  it('turns volume normalization off from Settings', async () => {
    // Given normalization is on
    await saveNormalizationEnabled(true);
    const { unmount } = render(<NormalizationSetting />);

    // When the user turns it off
    fireEvent.click(screen.getByText('Turn normalization off'));
    await waitFor(() => expect(screen.getByText('Turn normalization on')).toBeTruthy());
    const isEnabled = getNormalizationEnabled();
    unmount();
    await saveNormalizationEnabled(true);

    // Then playback stops normalizing
    expect(isEnabled).toBe(false);
  });
});
