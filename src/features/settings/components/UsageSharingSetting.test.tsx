import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();

const { getUsageSharingEnabled, saveUsageSharingEnabled } = await import(
  '@/features/settings/usage-sharing-preferences'
);
const { UsageSharingSetting } = await import('./UsageSharingSetting');

describe('usage sharing settings', () => {
  it('shows sharing off until the listener has answered', () => {
    // Given the listener has not answered the first-launch question

    // When the sharing card renders
    render(<UsageSharingSetting />);

    // Then it offers to turn sharing on
    expect(screen.getByText('Turn sharing on')).toBeTruthy();
  });

  it('turns usage and crash data sharing off from Settings', async () => {
    // Given sharing is on
    await saveUsageSharingEnabled(true);
    const { unmount } = render(<UsageSharingSetting />);

    // When the listener turns it off
    fireEvent.click(screen.getByText('Turn sharing off'));
    await waitFor(() => expect(screen.getByText('Turn sharing on')).toBeTruthy());
    const isEnabled = getUsageSharingEnabled();
    unmount();

    // Then the app stops sharing
    expect(isEnabled).toBe(false);
  });

  it('tells the listener what is shared and with whom', () => {
    // Given the Settings screen

    // When the sharing card renders
    render(<UsageSharingSetting />);

    // Then it names Expo and what stays private
    expect(screen.getByText(/Expo/)).toBeTruthy();
    expect(screen.getByText(/never server addresses, logins or what you listen to/)).toBeTruthy();
  });
});
