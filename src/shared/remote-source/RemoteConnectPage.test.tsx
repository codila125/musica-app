import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { silenceExpectedWarnings } from '@/lib/console.test-support';

import { RemoteConnectPage } from './RemoteConnectPage';

silenceExpectedWarnings();

function renderPage(overrides: Partial<React.ComponentProps<typeof RemoteConnectPage>> = {}): void {
  render(
    <RemoteConnectPage
      name="Jellyfin"
      isOpen
      onClose={() => {}}
      onConnect={async () => ({ ok: false, error: 'Invalid credentials' })}
      {...overrides}
    />,
  );
}

function pressConnectWithUrl(serverUrl: string): void {
  fireEvent.change(screen.getByLabelText('Server address'), { target: { value: serverUrl } });
  fireEvent.click(screen.getByText('Connect'));
}

describe('RemoteConnectPage', () => {
  it('shows a page with the connection fields', () => {
    // Given a server that is not connected

    // When the page opens
    renderPage();

    // Then the connection fields and action are visible
    expect(screen.getByRole('heading', { name: 'Connect to Jellyfin' })).toBeTruthy();
    expect(screen.getByLabelText('Server address')).toBeTruthy();
    expect(screen.getByLabelText('Username')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByText('Connect')).toBeTruthy();
  });

  it('shows the adapter error after a rejected connection', async () => {
    // Given connecting returns a user-facing error
    const onConnect = async () => ({ ok: false as const, error: 'Wrong credentials' });

    // When the connect action is pressed
    renderPage({ onConnect });
    pressConnectWithUrl('https://music.example.com');

    // Then the error is visible
    await waitFor(() => expect(screen.getByText('Wrong credentials')).toBeTruthy());
  });

  it('closes after a successful connection', async () => {
    // Given connecting succeeds
    let closeCount = 0;
    const onConnect = async () => ({ ok: true as const });

    // When the connect action is pressed
    renderPage({ onConnect, onClose: () => (closeCount += 1) });
    pressConnectWithUrl('https://music.example.com');

    // Then the page asks its parent to close
    await waitFor(() => expect(closeCount).toBe(1));
  });

  it('shows a generic error when connecting throws', async () => {
    // Given connecting throws unexpectedly
    const onConnect = async () => {
      throw new Error('network down');
    };

    // When the connect action is pressed
    renderPage({ onConnect });
    pressConnectWithUrl('https://music.example.com');

    // Then the generic connection error is visible
    await waitFor(() => expect(screen.getByText('Could not connect')).toBeTruthy());
  });

  it('goes back without connecting', () => {
    // Given the page is open
    let closeCount = 0;
    renderPage({ onClose: () => (closeCount += 1) });

    // When the back arrow is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    // Then the page asks its parent to close
    expect(closeCount).toBe(1);
  });
});
