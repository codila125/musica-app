import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import * as mediaLibrary from '@/lib/media-library';

import type { AudioAssetRecord } from '../library.types';

const permissionSpy = spyOn(mediaLibrary, 'getAudioPermission');
const requestPermissionSpy = spyOn(mediaLibrary, 'requestAudioPermission');
const fetchAssetsSpy = spyOn(mediaLibrary, 'fetchAudioAssets');

const { MusicSourceSetting } = await import('./MusicSourceSetting');

beforeEach(() => {
  permissionSpy.mockClear();
  requestPermissionSpy.mockClear();
  fetchAssetsSpy.mockClear();
  permissionSpy.mockResolvedValue(false);
  requestPermissionSpy.mockResolvedValue(false);
  fetchAssetsSpy.mockResolvedValue([]);
});

afterAll(() => {
  permissionSpy.mockRestore();
  requestPermissionSpy.mockRestore();
  fetchAssetsSpy.mockRestore();
});

describe('MusicSourceSetting', () => {
  it('selects local music from its source setting', () => {
    // Given local music is an available but inactive source
    let selectCount = 0;

    // When the source radio is pressed
    render(
      <MusicSourceSetting
        selection={{
          selected: false,
          disabled: false,
          onPress: () => {
            selectCount += 1;
          },
        }}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Local music' }));

    // Then local music becomes selected
    expect(selectCount).toBe(1);
  });

  it('asks for access when the local library is idle', () => {
    // Given local music access has not been requested

    // When the setting renders and its action is pressed
    render(<MusicSourceSetting />);
    fireEvent.click(screen.getByText('Grant access'));

    // Then access is requested
    expect(requestPermissionSpy).toHaveBeenCalledTimes(1);
  });

  it('shows progress while the local library is scanning', async () => {
    // Given local music is being scanned
    let resolveScan: (assets: readonly AudioAssetRecord[]) => void = () => {};
    fetchAssetsSpy.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveScan = resolve;
        }),
    );
    permissionSpy.mockResolvedValue(true);

    // When the setting renders
    render(<MusicSourceSetting />);

    // Then scanning progress is visible
    expect(await screen.findByRole('progressbar')).toBeTruthy();
    resolveScan([]);
  });

  it('shows a retry action when access is denied', async () => {
    // Given local music access was denied
    permissionSpy.mockResolvedValue(false);
    requestPermissionSpy.mockResolvedValue(false);

    // When the setting renders and access is requested
    render(<MusicSourceSetting />);
    fireEvent.click(screen.getByText('Grant access'));

    // Then the denial message and retry action are visible
    expect(await screen.findByText(/access denied/i)).toBeTruthy();
    expect(await screen.findByText('Try again')).toBeTruthy();
  });

  it('shows a retry action when scanning fails', async () => {
    // Given local music scanning failed
    permissionSpy.mockResolvedValue(true);
    fetchAssetsSpy.mockRejectedValue(new Error('scan failed'));

    // When the retry action is pressed
    render(<MusicSourceSetting />);

    // Then the error is visible and access is requested again
    expect(await screen.findByText('Could not load local music. Try again.')).toBeTruthy();
    fireEvent.click(screen.getByText('Try again'));
    expect(requestPermissionSpy).toHaveBeenCalledTimes(1);
  });

  it('shows the number of tracks when the local library is ready', async () => {
    // Given local music scanning found three tracks
    permissionSpy.mockResolvedValue(true);
    fetchAssetsSpy.mockResolvedValue([
      { id: 'one', uri: 'file:///one.mp3', filename: 'one.mp3', durationMs: 1000 },
      { id: 'two', uri: 'file:///two.mp3', filename: 'two.mp3', durationMs: 1000 },
      { id: 'three', uri: 'file:///three.mp3', filename: 'three.mp3', durationMs: 1000 },
    ]);

    // When the setting renders
    render(<MusicSourceSetting />);

    // Then the track count is visible
    expect(await screen.findByText('3 tracks found.')).toBeTruthy();
  });
});
