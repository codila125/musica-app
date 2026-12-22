import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AppState, Linking } from 'react-native';
import { silenceExpectedWarnings } from '@/lib/console.test-support';
import * as mediaLibrary from '@/lib/media-library';
import type { SourceRadioSelection } from '@/shared/components/SourceRadio';

silenceExpectedWarnings();

const permissionSpy = spyOn(mediaLibrary, 'getAudioPermission');
const requestPermissionSpy = spyOn(mediaLibrary, 'requestAudioPermission');
const appStateSpy = spyOn(AppState, 'addEventListener');
// react-native-web's Linking has no settings to open.
const openSettings = mock(async () => {});
Object.assign(Linking, { openSettings });

const { MusicSourceSetting } = await import('./MusicSourceSetting');

beforeEach(() => {
  appStateSpy.mockClear();
  openSettings.mockClear();
  permissionSpy.mockClear();
  requestPermissionSpy.mockClear();
  permissionSpy.mockResolvedValue(false);
  requestPermissionSpy.mockResolvedValue(false);
});

afterAll(() => {
  appStateSpy.mockRestore();
  permissionSpy.mockRestore();
  requestPermissionSpy.mockRestore();
});

async function renderMusicSourceSetting(
  selection: Partial<SourceRadioSelection> = {},
): Promise<void> {
  await act(async () => {
    render(
      <MusicSourceSetting
        selection={{ selected: false, disabled: false, onPress: () => {}, ...selection }}
      />,
    );
  });
}

async function pressAllow(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
  });
}

describe('MusicSourceSetting', () => {
  it('chooses the music on this phone once access is granted', async () => {
    // Given access is granted but another source is in use
    permissionSpy.mockResolvedValue(true);
    let selectCount = 0;
    await renderMusicSourceSetting({ onPress: () => (selectCount += 1) });

    // When it is chosen
    fireEvent.click(screen.getByRole('radio', { name: 'Music on this phone' }));

    // Then it becomes the source
    expect(selectCount).toBe(1);
  });

  it('asks for access when it has none', async () => {
    // Given local music access has not been requested
    await renderMusicSourceSetting();
    expect(screen.getByText('Needs access to your audio files')).toBeTruthy();

    // When Allow is pressed
    await pressAllow();

    // Then access is requested
    expect(requestPermissionSpy).toHaveBeenCalledTimes(1);
  });

  it('shows progress while access is being requested', async () => {
    // Given the operating system has not answered the permission request
    let resolveRequest: ((granted: boolean) => void) | undefined;
    requestPermissionSpy.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    // When the listener allows access
    await renderMusicSourceSetting();
    await pressAllow();

    // Then progress is visible until the request resolves
    expect(screen.getByRole('progressbar')).toBeTruthy();
    await act(async () => resolveRequest?.(true));
    expect(screen.getByText('Songs stored on this phone')).toBeTruthy();
  });

  it('explains how to turn access on when it is denied', async () => {
    // Given the phone refuses access
    await renderMusicSourceSetting();
    await pressAllow();
    expect(screen.getByText('Musica can’t see your music')).toBeTruthy();

    // When the explanation is put off
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));

    // Then it goes away and access can still be allowed
    expect(screen.queryByText('Musica can’t see your music')).toBeNull();
    expect(screen.getByText('Audio access is off')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeTruthy();
  });

  it('opens the phone settings from the explanation', async () => {
    // Given access was denied
    await renderMusicSourceSetting();
    await pressAllow();

    // When the phone settings are asked for
    fireEvent.click(screen.getByRole('button', { name: 'Open phone settings' }));

    // Then they open and the explanation is gone
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Musica can’t see your music')).toBeNull();
  });

  it('notices access that was turned on in the phone settings', async () => {
    // Given access was denied, then turned on outside Musica
    await renderMusicSourceSetting();
    await pressAllow();
    permissionSpy.mockResolvedValue(true);
    requestPermissionSpy.mockResolvedValue(true);

    // When the listener comes back
    await act(async () => {
      for (const [, listener] of appStateSpy.mock.calls) listener('active');
    });

    // Then the music can be used
    expect(screen.getByText('Songs stored on this phone')).toBeTruthy();
  });

  it('offers another try when checking permission fails', async () => {
    // Given the permission check fails
    permissionSpy.mockRejectedValue(new Error('permission check failed'));
    await renderMusicSourceSetting();
    expect(screen.getByText('Could not check local music access. Try again.')).toBeTruthy();

    // When Try again is pressed
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });

    // Then access is requested again
    expect(requestPermissionSpy).toHaveBeenCalledTimes(1);
  });
});
