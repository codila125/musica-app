import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { RemoteConnectForm } from './RemoteConnectForm';
import type { RemoteCredentials } from './remote-source.contract';

type ConnectSpy = {
  readonly attempts: RemoteCredentials[];
  readonly onConnect: (credentials: RemoteCredentials) => Promise<{ ok: true }>;
};

function makeConnectSpy(): ConnectSpy {
  const attempts: RemoteCredentials[] = [];
  return {
    attempts,
    onConnect: async (credentials) => {
      attempts.push(credentials);
      return { ok: true };
    },
  };
}

function renderForm(spy: ConnectSpy, onConnected: () => void = () => {}): void {
  render(<RemoteConnectForm name="Jellyfin" onConnect={spy.onConnect} onConnected={onConnected} />);
}

function pressConnectWithUrl(serverUrl: string): void {
  fireEvent.change(screen.getByPlaceholderText('Server URL'), { target: { value: serverUrl } });
  fireEvent.click(screen.getByText('Connect'));
}

describe('RemoteConnectForm address validation', () => {
  it('shows the reason and does not connect when the address has embedded credentials', async () => {
    // Given a form and an address carrying a username and password
    const spy = makeConnectSpy();
    renderForm(spy);

    // When connecting is pressed
    pressConnectWithUrl('https://ana:secret@jf.example.com');

    // Then the reason is shown inline and no connection is attempted
    await waitFor(() =>
      expect(
        screen.getByText(
          'Remove the username and password from the address and enter them in the login fields instead.',
        ),
      ).toBeTruthy(),
    );
    expect(spy.attempts).toEqual([]);
  });

  it('does not connect when the address is blank', async () => {
    // Given a form with no address
    const spy = makeConnectSpy();
    renderForm(spy);

    // When connecting is pressed
    pressConnectWithUrl('');

    // Then the user is asked for an address and nothing is attempted
    await waitFor(() =>
      expect(
        screen.getByText('Enter a server address like https://music.example.com'),
      ).toBeTruthy(),
    );
    expect(spy.attempts).toEqual([]);
  });

  it('connects with the normalized address when it is valid', async () => {
    // Given a form with a sloppy but valid address
    const spy = makeConnectSpy();
    renderForm(spy);

    // When connecting is pressed
    pressConnectWithUrl('  jf.example.com/jellyfin/?x=1 ');

    // Then the normalized address is sent
    await waitFor(() => expect(spy.attempts).toHaveLength(1));
    expect(spy.attempts[0]?.serverUrl).toBe('https://jf.example.com/jellyfin');
  });
});
