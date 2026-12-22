import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();

const { getUsageSharingEnabled, saveUsageSharingChoice, saveUsageSharingEnabled } = await import(
  '@/features/settings/usage-sharing-preferences'
);
const { PrivacyCard } = await import('./PrivacyCard');

function sharingState(): string | null {
  return screen
    .getByRole('switch', { name: 'Share usage and crash data' })
    .getAttribute('aria-checked');
}

describe('PrivacyCard', () => {
  it('shows sharing off until the listener has answered', async () => {
    // Given the listener has not answered the first-launch question
    await saveUsageSharingChoice('undecided');

    // When the card renders
    render(<PrivacyCard />);

    // Then sharing is off
    expect(sharingState()).toBe('false');
  });

  it('stops sharing usage and crash data when switched off', async () => {
    // Given sharing is on
    await saveUsageSharingEnabled(true);
    render(<PrivacyCard />);

    // When the listener turns it off
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(sharingState()).toBe('false'));

    // Then the app stops sharing
    expect(getUsageSharingEnabled()).toBe(false);
  });

  it('tells the listener what is never shared', () => {
    // Given the Settings page

    // When the card renders
    render(<PrivacyCard />);

    // Then it says what stays private
    expect(screen.getByText(/Never includes your server, logins or what you play/)).toBeTruthy();
  });
});
