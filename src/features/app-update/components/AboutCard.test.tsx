import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';

import { fakeUpdates, mockExpoUpdates } from '@/lib/expo-updates.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { getNotice } from '@/shared/overlays/notice.store';
import { respondWithJson, restoreFetch } from '@/shared/remote-source/fetch.test-support';

mockExpoUpdates();

const openedUrls: string[] = [];
let canOpenUrl = true;

// The real modules cannot load under Bun, so there is nothing to restore after this file.
mock.module('expo-constants', () => ({ default: { expoConfig: { version: '1.3.0' } } }));
mock.module('expo-linking', () => ({
  openURL: async (url: string) => {
    if (!canOpenUrl) throw new Error('no browser');
    openedUrls.push(url);
    return true;
  },
}));
// The test DOM reports the web, and only Android is offered an APK.
await mockModuleForFile('@/lib/app-environment', () => ({
  readAppEnvironment: () => ({ appVersion: '1.3.0', platformName: 'android' }),
}));

const { AboutCard } = await import('./AboutCard');

const announce = spyOn(AccessibilityInfo, 'announceForAccessibility');
const warn = spyOn(console, 'warn').mockImplementation(() => {});

async function press(label: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: label }));
  });
}

beforeEach(() => {
  mockExpoUpdates();
  openedUrls.length = 0;
  canOpenUrl = true;
  announce.mockClear();
  respondWithJson({ tag_name: 'v1.3.0' });
});
afterEach(restoreFetch);
afterAll(() => {
  announce.mockRestore();
  warn.mockRestore();
});

describe('AboutCard', () => {
  it('shows the installed version and checks nothing by itself', () => {
    // Given Settings

    // When the card renders
    render(<AboutCard />);

    // Then only the version and the button show
    expect(screen.getByText('Version 1.3.0')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeTruthy();
    expect(fakeUpdates.checkCount).toBe(0);
  });

  it('says and announces that the app is up to date', async () => {
    // Given nothing newer
    render(<AboutCard />);

    // When the listener checks
    await press('Check for updates');

    // Then the answer is shown and spoken
    expect(screen.getByText('Musica is up to date')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Musica is up to date');
  });

  it('checks only once when pressed twice before the button is busy', async () => {
    // Given a check that will not answer
    fakeUpdates.check = () => new Promise(() => {});
    render(<AboutCard />);
    const button = screen.getByRole('button', { name: 'Check for updates' });

    // When the button is pressed twice before it is drawn again
    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });

    // Then the server was asked once
    expect(fakeUpdates.checkCount).toBe(1);
  });

  it('cannot be pressed while checking', async () => {
    // Given a check that will not answer
    fakeUpdates.check = () => new Promise(() => {});
    render(<AboutCard />);

    // When the check is on its way
    await press('Check for updates');

    // Then the button is busy
    const button = screen.getByRole('button', { name: 'Checking…' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('restarts only once the listener asks', async () => {
    // Given a downloaded update
    fakeUpdates.context.isUpdatePending = true;
    render(<AboutCard />);
    await press('Check for updates');
    expect(fakeUpdates.reloadCount).toBe(0);

    // When the listener presses Restart
    await press('Restart');

    // Then the app reloads
    expect(fakeUpdates.reloadCount).toBe(1);
  });

  it('keeps offering Restart and says so when restarting fails', async () => {
    // Given a restart that fails
    fakeUpdates.context.isUpdatePending = true;
    fakeUpdates.reload = async () => {
      throw new Error('no host');
    };
    render(<AboutCard />);
    await press('Check for updates');

    // When the listener presses Restart
    await press('Restart');

    // Then a notice explains and the button stays
    expect(getNotice()?.title).toBe('Couldn’t restart');
    expect(screen.getByRole('button', { name: 'Restart' })).toBeTruthy();
  });

  it('opens the fixed APK address for a newer version', async () => {
    // Given a newer release that names another address
    respondWithJson({ tag_name: 'v1.4.0', html_url: 'https://example.com/other.apk' });
    render(<AboutCard />);
    await press('Check for updates');
    expect(screen.getByText('Version 1.4.0 is available')).toBeTruthy();

    // When the listener presses Download
    await press('Download');

    // Then the browser gets the fixed address
    expect(openedUrls).toEqual([
      'https://github.com/codila125/musica-app/releases/latest/download/musica.apk',
    ]);
  });

  it('can look for an over-the-air update again after opening the download', async () => {
    // Given a newer APK found while the over-the-air check was failing
    respondWithJson({ tag_name: 'v1.4.0' });
    fakeUpdates.check = async () => {
      throw new Error('offline');
    };
    render(<AboutCard />);
    await press('Check for updates');

    // When the listener opens the download
    await press('Download');

    // Then the check is offered again
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeTruthy();
  });

  it('says so when no browser can open the download', async () => {
    // Given a phone that cannot open links
    canOpenUrl = false;
    respondWithJson({ tag_name: 'v1.4.0' });
    render(<AboutCard />);
    await press('Check for updates');

    // When the listener presses Download
    await press('Download');

    // Then a notice explains
    expect(getNotice()?.title).toBe('Couldn’t open the download');
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
  });

  it('allows trying again after a failed check', async () => {
    // Given a check that failed
    respondWithJson({});
    render(<AboutCard />);
    await press('Check for updates');
    expect(screen.getByText('Couldn’t check for updates. Try again.')).toBeTruthy();

    // When the listener tries again with GitHub working
    respondWithJson({ tag_name: 'v1.3.0' });
    await press('Check for updates');

    // Then the new answer shows
    expect(screen.getByText('Musica is up to date')).toBeTruthy();
  });
});
