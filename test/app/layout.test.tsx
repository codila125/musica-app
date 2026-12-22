import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Platform, Share, Text } from 'react-native';
import { makeExpoRouterMock } from '@/app-shell/expo-router.test-support';
import { clearFatalError } from '@/features/crash-report/fatal-error.store';
import { setLaunchIntroStatus } from '@/features/launch/launch-intro.store';
import { silenceExpectedErrors } from '@/lib/console.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import { actAsync } from '@/lib/react.test-support';
import * as usageMonitoring from '@/lib/usage-monitoring';

type ScreenBehaviour = { shouldThrow: boolean; error: unknown };

const screenBehaviour: ScreenBehaviour = { shouldThrow: false, error: undefined };

function ScreenUnderTest(): ReactElement {
  if (screenBehaviour.shouldThrow) throw screenBehaviour.error;
  return <Text>Home screen</Text>;
}

function Nothing(): null {
  return null;
}

const openURL = mock(async (_url: string): Promise<true> => true);
const shareSpy = spyOn(Share, 'share');
const reportUsageErrorSpy = spyOn(usageMonitoring, 'reportUsageError');
const setUsageSharingSpy = spyOn(usageMonitoring, 'setUsageSharing');

type ConstantsState = { expoConfig: { version: string } | null };
type UpdatesState = { updateId: string | null; channel: string | null; isEmbeddedLaunch: boolean };

const constantsState: ConstantsState = { expoConfig: { version: '1.4.0' } };
const updatesState: UpdatesState = {
  updateId: 'update-1',
  channel: 'production',
  isEmbeddedLaunch: false,
};

const Tabs = Object.assign(ScreenUnderTest, { Screen: Nothing });

// The real modules cannot load under Bun, so there is nothing to restore after this file.
mock.module('expo-router', () => makeExpoRouterMock());
mock.module('expo-router/js-tabs', () => ({ Tabs }));
mock.module('expo-linking', () => ({ openURL }));
mock.module('expo-constants', () => ({
  default: {
    get expoConfig() {
      return constantsState.expoConfig;
    },
  },
}));
function mockUpdates(): void {
  mock.module('expo-updates', () => ({ ...updatesState }));
}

mockUpdates();

// react-native-web has no Appearance.setColorScheme, which the remounted shell calls in an effect.
await mockModuleForFile('@/lib/appearance', () => ({ setNativeAppearance: () => undefined }));

silenceExpectedErrors();

const { default: RootLayout } = await import('@/app/_layout');

async function renderRootLayout(): Promise<void> {
  await act(async () => {
    render(<RootLayout />);
  });
}

function makeScreenThrow(error: unknown): void {
  screenBehaviour.shouldThrow = true;
  screenBehaviour.error = error;
}

function readMailDraft(): { url: URL; body: string } {
  const url = new URL(openURL.mock.calls[0]?.[0] ?? '');
  return { url, body: url.searchParams.get('body') ?? '' };
}

async function pressShare(): Promise<void> {
  await actAsync(() => fireEvent.click(screen.getByText('Share error report')));
}

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;

const previousHandler = mock<GlobalHandler>();
let installedHandler: GlobalHandler = previousHandler;

function setDevelopmentBuild(isDevelopment: boolean): void {
  (globalThis as { __DEV__?: boolean }).__DEV__ = isDevelopment;
}

function raiseGlobalError(error: unknown, isFatal: boolean): void {
  act(() => installedHandler(error, isFatal));
}

beforeEach(() => {
  setLaunchIntroStatus('played');
  installedHandler = previousHandler;
  Object.defineProperty(globalThis, 'ErrorUtils', {
    configurable: true,
    writable: true,
    value: {
      getGlobalHandler: () => installedHandler,
      setGlobalHandler: (handler: GlobalHandler) => {
        installedHandler = handler;
      },
    },
  });
});

afterEach(async () => {
  await act(async () => {
    clearFatalError();
  });
  setDevelopmentBuild(false);
  previousHandler.mockReset();
  screenBehaviour.shouldThrow = false;
  screenBehaviour.error = undefined;
  constantsState.expoConfig = { version: '1.4.0' };
  updatesState.updateId = 'update-1';
  updatesState.channel = 'production';
  updatesState.isEmbeddedLaunch = false;
  mockUpdates();
  openURL.mockClear();
  shareSpy.mockReset();
  reportUsageErrorSpy.mockClear();
  setUsageSharingSpy.mockClear();
  setSystemTime();
});

afterAll(() => {
  reportUsageErrorSpy.mockRestore();
  setUsageSharingSpy.mockRestore();
});

describe('RootLayout', () => {
  it('shows the error screen when a non-Error value is thrown while rendering', async () => {
    // Given a screen that throws a plain string while rendering
    makeScreenThrow('boom');

    // When the root layout renders
    await renderRootLayout();

    // Then the error screen replaces the routes
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  it('renders the routes again when Try again is pressed and the screen no longer throws', async () => {
    // Given the error screen is showing for a throwing screen
    makeScreenThrow(new Error('boom'));
    await renderRootLayout();
    screenBehaviour.shouldThrow = false;

    // When Try again is pressed
    await actAsync(() => fireEvent.click(screen.getByText('Try again')));

    // Then the normal screen is back and the heading is gone
    expect(screen.getByText('Home screen')).toBeTruthy();
    expect(screen.queryByText('Something went wrong')).toBeNull();
  });

  it('shows the error screen again when Try again is pressed and the screen still throws', async () => {
    // Given the error screen is showing for a throwing screen
    makeScreenThrow(new Error('boom'));
    await renderRootLayout();

    // When Try again is pressed while the screen still throws
    await actAsync(() => fireEvent.click(screen.getByText('Try again')));

    // Then the error screen is shown again
    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });

  it('shows the error screen with Try again and Share error report when a screen throws while rendering', async () => {
    // Given a screen that throws an Error while rendering
    makeScreenThrow(new Error('boom'));

    // When the root layout renders
    await renderRootLayout();

    // Then the error screen offers both buttons
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.getByText('Share error report')).toBeTruthy();
  });

  it('opens a mail draft to the support address with the error, stack, version, update, OS and time', async () => {
    // Given a throwing screen caught at a known time
    setSystemTime(new Date('2026-12-08T09:30:00.000Z'));
    const error = new Error('boom');
    error.stack = 'Error: boom\n    at HomeScreen (home.tsx:12:3)';
    makeScreenThrow(error);
    await renderRootLayout();

    // When Share error report is pressed
    await pressShare();

    // Then one mail draft opens addressed to support with the full report
    const { url, body } = readMailDraft();
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('psb@psbaral.com.np');
    expect(url.searchParams.get('subject')).toBe('Musica error report 1.4.0');
    expect(body).toContain('Error: Error: boom');
    expect(body).toContain('Time: 2026-12-08T09:30:00.000Z');
    expect(body).toContain('App version: 1.4.0');
    expect(body).toContain('Update: update-1');
    expect(body).toContain('Channel: production');
    expect(body).toContain(`OS: ${Platform.OS} ${String(Platform.Version)}`);
    expect(body).toContain('Stack:\nError: boom\n    at HomeScreen (home.tsx:12:3)');
  });

  it('uses the embedded and none placeholders when running the embedded bundle without a channel', async () => {
    // Given the embedded bundle with no channel and no version
    updatesState.isEmbeddedLaunch = true;
    updatesState.updateId = 'embedded-manifest-id';
    updatesState.channel = null;
    mockUpdates();
    constantsState.expoConfig = null;
    makeScreenThrow(new Error('boom'));
    await renderRootLayout();

    // When Share error report is pressed
    await pressShare();

    // Then the report uses the placeholders
    const { url, body } = readMailDraft();
    expect(url.searchParams.get('subject')).toBe('Musica error report unknown');
    expect(body).toContain('App version: unknown');
    expect(body).toContain('Update: embedded');
    expect(body).not.toContain('embedded-manifest-id');
    expect(body).toContain('Channel: none');
  });

  it('exposes the error heading and both buttons to screen readers', async () => {
    // Given a throwing screen
    makeScreenThrow(new Error('boom'));

    // When the error screen shows
    await renderRootLayout();

    // Then the heading and both buttons carry their roles and names
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share error report' })).toBeTruthy();
  });

  it('opens the share sheet with the same report when the mail draft cannot open', async () => {
    // Given no mail app can open the draft and the share sheet works
    openURL.mockRejectedValueOnce(new Error('no mail app'));
    shareSpy.mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    makeScreenThrow(new Error('boom'));
    await renderRootLayout();

    // When Share error report is pressed
    await pressShare();

    // Then the share sheet opens with the report text that the mail draft carried
    const { body } = readMailDraft();
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy.mock.calls[0]?.[0]).toEqual({
      message: body,
      title: 'Musica error report 1.4.0',
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tells the user when neither a mail draft nor the share sheet can open', async () => {
    // Given neither the mail draft nor the share sheet can open
    openURL.mockRejectedValueOnce(new Error('no mail app'));
    shareSpy.mockRejectedValue(new Error('no share sheet'));
    makeScreenThrow(new Error('boom'));
    await renderRootLayout();

    // When Share error report is pressed
    await pressShare();

    // Then the screen says so and Share can be pressed again
    expect(screen.getByRole('alert').textContent).toBe("Couldn't open an app to share the report.");
    expect(
      screen.getByRole('button', { name: 'Share error report' }).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('replaces server URLs and credentials in the shared report with [redacted]', async () => {
    // Given a screen whose error message and stack carry every credential shape
    const error = new Error(
      [
        'GET https://music.example.com:4533/rest/ping.view?u=alice&t=abc123&s=salt99 failed',
        'http://192.168.1.10:8096/Audio/x/stream?ApiKey=k3y',
        'Authorization: MediaBrowser Client="Musica", Token="secret-token"',
        'password=hunter2',
        'X-Emby-Token=emby-secret',
        '{"AccessToken":"tok\\"en-secret"}',
        'u=bare-user&p=enc:6869',
        'Authorization: Bearer bearer-secret',
        '{"Username":"jelly-user","Pw":"jelly-secret"}',
      ].join('\n'),
    );
    error.stack = 'Error: boom\n    at login (api_key=k3y&password=hunter2)';
    makeScreenThrow(error);
    await renderRootLayout();

    // When Share error report is pressed
    await pressShare();

    // Then the shared text is redacted and keeps none of the original values
    const { body } = readMailDraft();
    expect(body).toContain('[redacted]');
    expect(body).not.toMatch(
      /music\.example\.com|alice|abc123|salt99|k3y|secret-token|hunter2|192\.168\.1\.10|emby-secret|en-secret|bare-user|6869|bearer-secret|jelly-user|jelly-secret/,
    );
  });

  it('shows the error screen and reports a fatal error raised outside rendering in a release build', async () => {
    // Given the routes are showing in a release build
    await renderRootLayout();
    const error = new Error('timer exploded');

    // When a fatal error is raised outside rendering
    raiseGlobalError(error, true);

    // Then the error screen shows, the previous handler is skipped and the report describes it
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeTruthy();
    expect(previousHandler).not.toHaveBeenCalled();
    await pressShare();
    expect(readMailDraft().body).toContain('timer exploded');
  });

  it('records a render error with usage monitoring', async () => {
    // Given a screen that throws while rendering
    const error = new Error('render exploded');
    makeScreenThrow(error);

    // When the root layout renders
    await renderRootLayout();

    // Then the caught error is sent to usage monitoring
    expect(reportUsageErrorSpy).toHaveBeenCalledWith(error);
  });

  it('records a fatal error raised outside rendering with usage monitoring', async () => {
    // Given the routes are showing in a release build
    await renderRootLayout();
    const error = new Error('timer exploded');

    // When a fatal error is raised outside rendering
    raiseGlobalError(error, true);

    // Then the error is sent to usage monitoring, which never sees it otherwise
    expect(reportUsageErrorSpy).toHaveBeenCalledWith(error);
  });

  it('records a non-fatal error raised outside rendering with usage monitoring', async () => {
    // Given the routes are showing
    await renderRootLayout();
    const error = new Error('soft failure');

    // When a non-fatal error is raised outside rendering
    raiseGlobalError(error, false);

    // Then the error is sent to usage monitoring once
    expect(reportUsageErrorSpy).toHaveBeenCalledTimes(1);
    expect(reportUsageErrorSpy).toHaveBeenCalledWith(error);
  });

  it('applies the saved usage sharing choice at launch', async () => {
    // Given nothing has been saved

    // When the root layout mounts
    await renderRootLayout();

    // Then usage monitoring is told not to collect until the listener agrees
    expect(setUsageSharingSpy).toHaveBeenCalledWith(false);
  });

  it('renders the routes again when Try again is pressed after a fatal error', async () => {
    // Given the error screen is showing for a fatal error
    await renderRootLayout();
    raiseGlobalError(new Error('timer exploded'), true);

    // When Try again is pressed
    await actAsync(() => fireEvent.click(screen.getByText('Try again')));

    // Then the routes are back
    expect(screen.getByText('Home screen')).toBeTruthy();
    expect(screen.queryByText('Something went wrong')).toBeNull();
  });

  it('passes a non-fatal error unchanged to the previously installed handler', async () => {
    // Given the routes are showing
    await renderRootLayout();
    const error = new Error('minor');

    // When a non-fatal error is raised
    raiseGlobalError(error, false);

    // Then the previous handler receives it and the routes still show
    expect(previousHandler).toHaveBeenCalledWith(error, false);
    expect(screen.getByText('Home screen')).toBeTruthy();
  });

  it('passes a fatal error unchanged to the previously installed handler in a development build', async () => {
    // Given the routes are showing in a development build
    setDevelopmentBuild(true);
    await renderRootLayout();
    const error = new Error('dev crash');

    // When a fatal error is raised
    raiseGlobalError(error, true);

    // Then the previous handler receives it and the routes still show
    expect(previousHandler).toHaveBeenCalledWith(error, true);
    expect(screen.getByText('Home screen')).toBeTruthy();
  });
});
