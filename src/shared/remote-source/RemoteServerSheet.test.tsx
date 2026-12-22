import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { silenceExpectedWarnings } from '@/lib/console.test-support';

import { RemoteServerSheet } from './RemoteServerSheet';

silenceExpectedWarnings();

function renderSheet(onDisconnect: () => Promise<void>, onClose: () => void = () => {}): void {
  render(
    <RemoteServerSheet
      name="Jellyfin"
      serverUrl="https://music.example.com"
      trackCount={847}
      isOpen
      onClose={onClose}
      onDisconnect={onDisconnect}
    />,
  );
}

describe('RemoteServerSheet', () => {
  it('shows where the connected server is', () => {
    // Given a connected server

    // When its sheet opens
    renderSheet(async () => {});

    // Then its address and size are shown
    expect(screen.getByText('music.example.com')).toBeTruthy();
    expect(screen.getByText('Connected · 847 songs')).toBeTruthy();
  });

  it('is busy while disconnecting', async () => {
    // Given disconnecting takes a while
    const handleDisconnect = mock(() => new Promise<void>(() => {}));
    renderSheet(handleDisconnect);

    // When Disconnect is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));

    // Then the button says so and cannot be pressed again
    const button = await screen.findByRole('button', { name: 'Disconnecting…' });
    fireEvent.click(button);
    expect(handleDisconnect).toHaveBeenCalledTimes(1);
  });

  it('offers another try when disconnecting fails', async () => {
    // Given disconnecting fails
    renderSheet(() => Promise.reject(new Error('storage failed')));

    // When Disconnect is pressed
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));

    // Then the problem is shown and the button is back
    await waitFor(() => expect(screen.getByText('Could not disconnect. Try again.')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeTruthy();
  });

  it('closes without disconnecting', () => {
    // Given the sheet is open
    const handleClose = mock();
    renderSheet(async () => {}, handleClose);

    // When Close is pressed
    fireEvent.click(screen.getByText('Close'));

    // Then it asks to close
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});
