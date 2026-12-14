import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RemoteSourceSetting } from './RemoteSourceSetting';
import type { RemoteSourceAdapter } from './remote-source.contract';

type TestConnection = { readonly serverUrl: string };

const adapter: RemoteSourceAdapter<TestConnection> = {
  name: 'Test server',
  storageKey: 'test.server',
  connect: async () => ({
    ok: true,
    connection: { serverUrl: 'https://example.com' },
    trackCount: 7,
  }),
  reconnect: async () => ({ ok: false }),
  fetchTracks: async () => [],
};

describe('RemoteSourceSetting', () => {
  it('disables source selection while the source is disconnected', async () => {
    // Given a disconnected remote source
    let selectCount = 0;
    render(
      <RemoteSourceSetting
        adapter={adapter}
        selection={{
          selected: false,
          disabled: false,
          onPress: () => {
            selectCount += 1;
          },
        }}
      />,
    );

    // When the source setting finishes checking its connection
    const radio = await screen.findByRole('radio', { name: 'Test server' });
    fireEvent.click(radio);

    // Then the disconnected source cannot be selected
    expect(radio.getAttribute('aria-disabled')).toBe('true');
    expect(selectCount).toBe(0);
  });

  it('connects, shows the track count, and disconnects the source', async () => {
    // Given a remote source with no saved connection
    render(<RemoteSourceSetting adapter={adapter} />);
    await waitFor(() => expect(screen.getByText('Connect Test server')).toBeTruthy());

    // When the source is connected through its setting
    fireEvent.click(screen.getByText('Connect Test server'));
    fireEvent.change(screen.getByPlaceholderText('Server URL'), {
      target: { value: 'https://example.com' },
    });
    fireEvent.click(screen.getByText('Connect'));

    // Then the setting shows the connected source and its track count
    await waitFor(() => expect(screen.getByText('Test server · 7 tracks')).toBeTruthy());
    fireEvent.click(screen.getByText('Test server · 7 tracks'));
    expect(screen.getByText('Connected to https://example.com')).toBeTruthy();

    // When the connected source is disconnected
    fireEvent.click(screen.getByText('Disconnect'));

    // Then the setting returns to its disconnected state
    await waitFor(() => expect(screen.getByText('Connect Test server')).toBeTruthy());
  });
});
