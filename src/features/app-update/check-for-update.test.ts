import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { fakeUpdates, mockExpoUpdates } from '@/lib/expo-updates.test-support';
import {
  capturedRequest,
  rejectWith,
  respondWithCapturedJson,
  restoreFetch,
} from '@/shared/remote-source/fetch.test-support';

mockExpoUpdates();
const { checkForUpdate } = await import('./check-for-update');

const ANDROID = { platformName: 'android', appVersion: '1.3.0' };
const IOS = { platformName: 'ios', appVersion: '1.3.0' };

const warn = spyOn(console, 'warn').mockImplementation(() => {});

function failOverTheAir(): void {
  fakeUpdates.check = async () => {
    throw new Error('update server unreachable');
  };
}

beforeEach(() => mockExpoUpdates());
afterEach(restoreFetch);
afterAll(() => warn.mockRestore());

describe('checkForUpdate', () => {
  it('is ready to restart without asking GitHub when an update was downloaded', async () => {
    // Given an update waiting to start
    fakeUpdates.context.isUpdatePending = true;
    respondWithCapturedJson({ tag_name: 'v9.0.0' });

    // When checking
    const outcome = await checkForUpdate(ANDROID);

    // Then a restart is offered and nothing else is asked
    expect(outcome).toEqual({ status: 'ready' });
    expect(capturedRequest.url).toBe('');
  });

  it('offers a newer APK on Android', async () => {
    // Given a newer release
    respondWithCapturedJson({ tag_name: 'v1.4.0' });

    // When checking
    const outcome = await checkForUpdate(ANDROID);

    // Then it can be downloaded
    expect(outcome).toEqual({ status: 'available', version: '1.4.0' });
  });

  it('is up to date on Android when the release is the installed one', async () => {
    // Given no newer release
    respondWithCapturedJson({ tag_name: 'v1.3.0' });

    // When checking
    const outcome = await checkForUpdate(ANDROID);

    // Then there is nothing to do
    expect(outcome).toEqual({ status: 'upToDate' });
  });

  it('never asks GitHub on iOS', async () => {
    // Given an iPhone with nothing newer over the air
    respondWithCapturedJson({ tag_name: 'v9.0.0' });

    // When checking
    const outcome = await checkForUpdate(IOS);

    // Then it is up to date
    expect(outcome).toEqual({ status: 'upToDate' });
    expect(capturedRequest.url).toBe('');
  });

  it('still offers a newer APK when the over-the-air step fails', async () => {
    // Given the update server fails and a newer release exists
    failOverTheAir();
    respondWithCapturedJson({ tag_name: 'v1.4.0' });

    // When checking
    const outcome = await checkForUpdate(ANDROID);

    // Then the APK is offered
    expect(outcome).toEqual({ status: 'available', version: '1.4.0' });
  });

  it.each([ANDROID, IOS])(
    'does not claim up to date on $platformName after a failure',
    async (app) => {
      // Given the update server fails and no newer release exists
      failOverTheAir();
      respondWithCapturedJson({ tag_name: 'v1.3.0' });

      // When checking
      const outcome = await checkForUpdate(app);

      // Then the check failed
      expect(outcome).toEqual({ status: 'failed' });
    },
  );

  it('fails and logs why when GitHub cannot be reached', async () => {
    // Given no connection to GitHub
    rejectWith(new Error('offline'));

    // When checking
    const outcome = await checkForUpdate(ANDROID);

    // Then the check failed and the cause is kept
    expect(outcome).toEqual({ status: 'failed' });
    expect(warn).toHaveBeenCalledWith('Failed to check for a new APK', expect.any(Error));
  });

  it('fails when the installed version is unknown', async () => {
    // Given a build that does not say its version
    respondWithCapturedJson({ tag_name: 'v1.4.0' });

    // When checking
    const outcome = await checkForUpdate({ platformName: 'android', appVersion: null });

    // Then nothing can be compared
    expect(outcome).toEqual({ status: 'failed' });
  });
});
