import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { silenceExpectedWarnings } from '@/lib/console.test-support';
import * as mediaLibrary from '@/lib/media-library';
import type { SourceRadioSelection } from '@/shared/components/SourceRadio';

silenceExpectedWarnings();

const permissionSpy = spyOn(mediaLibrary, 'getAudioPermission');
const requestPermissionSpy = spyOn(mediaLibrary, 'requestAudioPermission');

const { MusicSourceSetting } = await import('./MusicSourceSetting');

beforeEach(() => {
  permissionSpy.mockClear();
  requestPermissionSpy.mockClear();
  permissionSpy.mockResolvedValue(false);
  requestPermissionSpy.mockResolvedValue(false);
});

afterAll(() => {
  permissionSpy.mockRestore();
  requestPermissionSpy.mockRestore();
});

async function renderMusicSourceSetting(selection?: SourceRadioSelection): Promise<void> {
  await act(async () => {
    render(<MusicSourceSetting selection={selection} />);
  });
}

describe('MusicSourceSetting', () => {
  it('selects local music from its source setting', async () => {
    // Given local music is an available but inactive source
    let selectCount = 0;

    // When the source radio is pressed
    await renderMusicSourceSetting({
      selected: false,
      disabled: false,
      onPress: () => {
        selectCount += 1;
      },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Local music' }));

    // Then local music becomes selected
    expect(selectCount).toBe(1);
  });

  it('asks for access when the local library is idle', async () => {
    // Given local music access has not been requested

    // When the setting renders and its action is pressed
    await renderMusicSourceSetting();
    await act(async () => {
      fireEvent.click(screen.getByText('Grant access'));
    });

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

    // When the user requests local music access
    await renderMusicSourceSetting();
    fireEvent.click(screen.getByText('Grant access'));

    // Then access progress is visible until permission resolves
    expect(await screen.findByRole('progressbar')).toBeTruthy();
    await act(async () => resolveRequest?.(true));
    expect(await screen.findByText(/access granted/i)).toBeTruthy();
  });

  it('shows a retry action when access is denied', async () => {
    // Given local music access was denied
    permissionSpy.mockResolvedValue(false);
    requestPermissionSpy.mockResolvedValue(false);

    // When the setting renders and access is requested
    await renderMusicSourceSetting();
    fireEvent.click(screen.getByText('Grant access'));

    // Then the denial message and retry action are visible
    expect(await screen.findByText(/access denied/i)).toBeTruthy();
    expect(await screen.findByText('Try again')).toBeTruthy();
  });

  it('shows a retry action when checking permission fails', async () => {
    // Given the permission check fails
    permissionSpy.mockRejectedValue(new Error('permission check failed'));

    // When the retry action is pressed
    await renderMusicSourceSetting();

    // Then the error is visible and access is requested again
    expect(await screen.findByText('Could not check local music access. Try again.')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText('Try again'));
    });
    expect(requestPermissionSpy).toHaveBeenCalledTimes(1);
  });

  it('shows access status when permission is already granted', async () => {
    // Given local music access is already granted
    permissionSpy.mockResolvedValue(true);

    // When the setting renders
    await renderMusicSourceSetting();

    // Then it confirms access without enumerating tracks
    expect(
      await screen.findByText(
        'Access granted. Choose Local music as your source to browse tracks.',
      ),
    ).toBeTruthy();
  });
});
