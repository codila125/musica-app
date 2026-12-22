import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { silenceExpectedWarnings } from '@/lib/console.test-support';

import { RemoteConnectModal } from './RemoteConnectModal';

silenceExpectedWarnings();

function renderModal(
  overrides: Partial<React.ComponentProps<typeof RemoteConnectModal>> = {},
): void {
  render(
    <RemoteConnectModal
      name="Jellyfin"
      visible
      onClose={() => {}}
      onConnect={async () => ({ ok: false, error: 'Invalid credentials' })}
      onDisconnect={async () => {}}
      {...overrides}
    />,
  );
}

function pressConnectWithUrl(serverUrl: string): void {
  fireEvent.change(screen.getByPlaceholderText('Server URL'), { target: { value: serverUrl } });
  fireEvent.click(screen.getByText('Connect'));
}

describe('RemoteConnectModal', () => {
  it('shows connection fields when disconnected', () => {
    // Given a visible modal without a saved connection

    // When the modal renders
    renderModal();

    // Then the connection fields and action are visible
    expect(screen.getByText('Jellyfin')).toBeTruthy();
    expect(screen.getByPlaceholderText('Server URL')).toBeTruthy();
    expect(screen.getByPlaceholderText('Username')).toBeTruthy();
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
    expect(screen.getByText('Connect')).toBeTruthy();
  });

  it('shows the adapter error after a rejected connection', async () => {
    // Given connecting returns a user-facing error
    const onConnect = async () => ({ ok: false as const, error: 'Wrong credentials' });

    // When the connect action is pressed
    renderModal({ onConnect });
    pressConnectWithUrl('https://jf.example.com');

    // Then the error is visible
    await waitFor(() => expect(screen.getByText('Wrong credentials')).toBeTruthy());
  });

  it('closes after a successful connection', async () => {
    // Given connecting succeeds
    let closeCount = 0;
    const onConnect = async () => ({ ok: true as const });

    // When the connect action is pressed
    renderModal({ onConnect, onClose: () => (closeCount += 1) });
    pressConnectWithUrl('https://jf.example.com');

    // Then the modal asks its parent to close
    await waitFor(() => expect(closeCount).toBe(1));
  });

  it('shows a generic error when connecting throws', async () => {
    // Given connecting throws unexpectedly
    const onConnect = async () => {
      throw new Error('network down');
    };

    // When the connect action is pressed
    renderModal({ onConnect });
    pressConnectWithUrl('https://jf.example.com');

    // Then the generic connection error is visible
    await waitFor(() => expect(screen.getByText('Could not connect. Try again.')).toBeTruthy());
  });

  it('disconnects a saved connection', async () => {
    // Given a visible modal with a saved server
    let disconnectCount = 0;
    const onDisconnect = async () => {
      disconnectCount += 1;
    };

    // When the disconnect action is pressed
    renderModal({ connectedServerUrl: 'https://jf.example.com', onDisconnect });
    fireEvent.click(screen.getByText('Disconnect'));

    // Then the disconnect callback runs
    await waitFor(() => expect(disconnectCount).toBe(1));
  });

  it('shows a generic error when disconnecting throws', async () => {
    // Given disconnecting throws unexpectedly
    const onDisconnect = async () => {
      throw new Error('storage failed');
    };

    // When the disconnect action is pressed
    renderModal({ connectedServerUrl: 'https://jf.example.com', onDisconnect });
    fireEvent.click(screen.getByText('Disconnect'));

    // Then the generic disconnect error is visible
    await waitFor(() => expect(screen.getByText('Could not disconnect. Try again.')).toBeTruthy());
  });
});
