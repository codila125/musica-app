import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { SourceRadioSelection } from '@/shared/components/SourceRadio';

import { RemoteSourceSetting } from './RemoteSourceSetting';
import type { RemoteSourceAdapter } from './remote-source.contract';

type TestConnection = { readonly serverUrl: string };

const adapter: RemoteSourceAdapter<TestConnection> = {
  name: 'Test server',
  storageKey: 'test.server',
  connect: async () => ({
    ok: true,
    connection: { serverUrl: 'https://music.example.com' },
    trackCount: 7,
  }),
  reconnect: async () => ({ ok: false }),
  fetchTracks: async () => [],
};

function renderSetting(selection: Partial<SourceRadioSelection> = {}): void {
  render(
    <RemoteSourceSetting
      adapter={adapter}
      description="A server for tests"
      selection={{ selected: false, disabled: false, onPress: () => {}, ...selection }}
    />,
  );
}

async function connectServer(): Promise<void> {
  fireEvent.click(await screen.findByLabelText('Connect Test server'));
  fireEvent.change(screen.getByLabelText('Server address'), {
    target: { value: 'https://music.example.com' },
  });
  fireEvent.click(screen.getByLabelText('Connect'));
  await waitFor(() => expect(screen.getByText('Connected · 7 songs')).toBeTruthy());
}

describe('RemoteSourceSetting', () => {
  it('offers to connect, not to choose, a source that is disconnected', async () => {
    // Given a source with no saved connection

    // When its row has finished checking
    renderSetting();
    const button = await screen.findByRole('button', { name: 'Connect Test server' });

    // Then it can be connected but not chosen
    expect(button).toBeTruthy();
    expect(screen.getByText('A server for tests')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('can be chosen once connected', async () => {
    // Given a connected source that is not in use
    let selectCount = 0;
    renderSetting({ onPress: () => (selectCount += 1) });
    await connectServer();

    // When it is chosen
    fireEvent.click(screen.getByRole('radio', { name: 'Test server' }));

    // Then it becomes the source
    expect(selectCount).toBe(1);
  });

  it('opens the server and disconnects it', async () => {
    // Given a connected source with its details open
    renderSetting({ selected: true });
    await connectServer();
    fireEvent.click(screen.getByText('Connected · 7 songs'));
    expect(screen.getByText('music.example.com')).toBeTruthy();

    // When it is disconnected
    fireEvent.click(screen.getByLabelText('Disconnect'));

    // Then the row offers to connect again and the details are gone
    await screen.findByLabelText('Connect Test server');
    await waitFor(() => expect(screen.queryByText('music.example.com') === null).toBe(true));
  });
});
