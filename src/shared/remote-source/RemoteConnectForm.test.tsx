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
  fireEvent.change(screen.getByLabelText('Server address'), { target: { value: serverUrl } });
  fireEvent.click(screen.getByText('Connect'));
}

const INSECURE_WARNING = 'This connection isn’t private';

describe('RemoteConnectForm address validation', () => {
  it('shows the reason and does not connect when the address has embedded credentials', async () => {
    // Given a form and an address carrying a username and password
    const spy = makeConnectSpy();
    renderForm(spy);

    // When connecting is pressed
    pressConnectWithUrl('https://ana:secret@music.example.com');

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
    pressConnectWithUrl('  music.example.com/jellyfin/?x=1 ');

    // Then the normalized address is sent
    await waitFor(() => expect(spy.attempts).toHaveLength(1));
    expect(spy.attempts[0]?.serverUrl).toBe('https://music.example.com/jellyfin');
  });
});

describe('RemoteConnectForm plain HTTP warning', () => {
  it('warns and waits for confirmation before using http over the internet', async () => {
    // Given a form with an http address on a public host
    const spy = makeConnectSpy();
    renderForm(spy);

    // When connecting is pressed
    pressConnectWithUrl('http://music.example.com');

    // Then the warning is shown and nothing is attempted yet
    await waitFor(() => expect(screen.getByText(INSECURE_WARNING)).toBeTruthy());
    expect(screen.getByText('Connect anyway')).toBeTruthy();
    expect(spy.attempts).toEqual([]);
  });

  it('connects after the warning is confirmed', async () => {
    // Given the warning is showing for an http public address
    const spy = makeConnectSpy();
    let connectedCount = 0;
    renderForm(spy, () => (connectedCount += 1));
    pressConnectWithUrl('http://music.example.com');
    await waitFor(() => expect(screen.getByText('Connect anyway')).toBeTruthy());

    // When the user confirms
    fireEvent.click(screen.getByText('Connect anyway'));

    // Then the connection is attempted over http
    await waitFor(() => expect(connectedCount).toBe(1));
    expect(spy.attempts[0]?.serverUrl).toBe('http://music.example.com');
  });

  it('withdraws the warning when the address is edited', async () => {
    // Given the warning is showing
    const spy = makeConnectSpy();
    renderForm(spy);
    pressConnectWithUrl('http://music.example.com');
    await waitFor(() => expect(screen.getByText(INSECURE_WARNING)).toBeTruthy());

    // When the address is changed
    fireEvent.change(screen.getByLabelText('Server address'), {
      target: { value: 'https://music.example.com' },
    });

    // Then the stale warning disappears
    expect(screen.queryByText(INSECURE_WARNING)).toBeNull();
  });

  it('connects directly over http on a local network without a warning', async () => {
    // Given a form with a LAN http address
    const spy = makeConnectSpy();
    renderForm(spy);

    // When connecting is pressed
    pressConnectWithUrl('http://192.168.1.5:8096');

    // Then it connects immediately and no warning appears
    await waitFor(() => expect(spy.attempts).toHaveLength(1));
    expect(screen.queryByText(INSECURE_WARNING)).toBeNull();
  });

  it('connects directly over https without a warning', async () => {
    // Given a form with a public https address
    const spy = makeConnectSpy();
    renderForm(spy);

    // When connecting is pressed
    pressConnectWithUrl('https://music.example.com');

    // Then it connects immediately and no warning appears
    await waitFor(() => expect(spy.attempts).toHaveLength(1));
    expect(screen.queryByText(INSECURE_WARNING)).toBeNull();
  });
});

describe('RemoteConnectForm problems', () => {
  it('splits a refused login into what happened and what to do', async () => {
    // Given a server that refuses the login
    render(
      <RemoteConnectForm
        name="Jellyfin"
        onConnect={async () => ({
          ok: false,
          error: 'Login failed. Check your username and password.',
        })}
        onConnected={() => {}}
      />,
    );

    // When connecting is pressed
    pressConnectWithUrl('https://music.example.com');

    // Then both parts are shown and the button offers another try
    await waitFor(() => expect(screen.getByText('Login failed')).toBeTruthy());
    expect(screen.getByText('Check your username and password.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('is busy until the server answers', async () => {
    // Given a server that has not answered
    render(
      <RemoteConnectForm
        name="Jellyfin"
        onConnect={() => new Promise(() => {})}
        onConnected={() => {}}
      />,
    );

    // When connecting is pressed
    pressConnectWithUrl('https://music.example.com');

    // Then the button says so and cannot be pressed again
    const button = await screen.findByRole('button', { name: 'Connecting…' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('shows and hides the password', () => {
    // Given a hidden password
    renderForm(makeConnectSpy());
    const field = screen.getByLabelText('Password');
    expect(field.getAttribute('type')).toBe('password');

    // When it is revealed
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));

    // Then it can be read
    expect(field.getAttribute('type')).not.toBe('password');
  });
});
