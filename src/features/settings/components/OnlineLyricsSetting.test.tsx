import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();
const SecureStore = await import('expo-secure-store');
const { OnlineLyricsSetting } = await import('./OnlineLyricsSetting');

describe('online lyrics setting', () => {
  it('turns online lyrics off from Settings', async () => {
    // Given online lyrics are on
    render(<OnlineLyricsSetting />);

    // When the listener turns them off
    fireEvent.click(screen.getByText('Turn online lyrics off'));

    // Then the choice is saved and the button offers to turn them back on
    await waitFor(() => expect(screen.getByText('Turn online lyrics on')).toBeTruthy());
    expect(await SecureStore.getItemAsync('lyrics.online-enabled')).toBe('false');
  });

  it('shows the choice saved in an earlier session', async () => {
    // Given online lyrics were turned off earlier
    await SecureStore.setItemAsync('lyrics.online-enabled', 'false');

    // When Settings opens
    render(<OnlineLyricsSetting />);

    // Then the button offers to turn them on
    await waitFor(() => expect(screen.getByText('Turn online lyrics on')).toBeTruthy());
  });
});
