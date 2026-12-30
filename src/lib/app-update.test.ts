import { afterEach, beforeEach, describe, expect, it } from 'bun:test';

import { fakeUpdates, mockExpoUpdates } from './expo-updates.test-support';

mockExpoUpdates();
const { downloadOverTheAirUpdate, restartApp } = await import('./app-update');

const globals = globalThis as { __DEV__?: boolean };

beforeEach(() => mockExpoUpdates());

afterEach(() => {
  globals.__DEV__ = false;
});

describe('downloadOverTheAirUpdate', () => {
  it('downloads a newer update so it is ready to start', async () => {
    // Given the server has a newer update
    fakeUpdates.check = async () => ({ isAvailable: true, isRollBackToEmbedded: false });

    // When looking for one
    const result = await downloadOverTheAirUpdate();

    // Then it is fetched and ready
    expect(result).toBe('ready');
    expect(fakeUpdates.fetchCount).toBe(1);
  });

  it('downloads a rollback to the built-in version', async () => {
    // Given the server rolled the update back
    fakeUpdates.check = async () => ({ isAvailable: false, isRollBackToEmbedded: true });
    fakeUpdates.fetch = async () => ({ isNew: false, isRollBackToEmbedded: true });

    // When looking for an update
    const result = await downloadOverTheAirUpdate();

    // Then the rollback is ready to start
    expect(result).toBe('ready');
  });

  it('finds nothing when the server has nothing newer', async () => {
    // Given no newer update

    // When looking for one
    const result = await downloadOverTheAirUpdate();

    // Then nothing is downloaded
    expect(result).toBe('none');
    expect(fakeUpdates.fetchCount).toBe(0);
  });

  it('offers an update downloaded at launch without asking the server', async () => {
    // Given launch already downloaded an update and the phone is now offline
    fakeUpdates.context.isUpdatePending = true;
    fakeUpdates.check = async () => {
      throw new Error('offline');
    };

    // When looking for an update
    const result = await downloadOverTheAirUpdate();

    // Then the waiting one is ready
    expect(result).toBe('ready');
  });

  it('fails when an available update cannot be downloaded', async () => {
    // Given an update that yields nothing when fetched
    fakeUpdates.check = async () => ({ isAvailable: true, isRollBackToEmbedded: false });
    fakeUpdates.fetch = async () => ({ isNew: false, isRollBackToEmbedded: false });

    // When looking for an update
    const result = downloadOverTheAirUpdate();

    // Then it is a failure, not "nothing new"
    await expect(result).rejects.toThrow('could not be downloaded');
  });

  it('skips the server when updates are disabled', async () => {
    // Given a build without updates
    mockExpoUpdates({ isEnabled: false });

    // When looking for an update
    const result = await downloadOverTheAirUpdate();

    // Then nothing is asked
    expect(result).toBe('none');
    expect(fakeUpdates.checkCount).toBe(0);
  });

  it('skips the server in a development build', async () => {
    // Given a development build, where the update functions throw
    globals.__DEV__ = true;

    // When looking for an update
    const result = await downloadOverTheAirUpdate();

    // Then nothing is asked
    expect(result).toBe('none');
    expect(fakeUpdates.checkCount).toBe(0);
  });
});

describe('restartApp', () => {
  it('reloads the app', async () => {
    // Given a running app

    // When it is restarted
    await restartApp();

    // Then it is reloaded once
    expect(fakeUpdates.reloadCount).toBe(1);
  });
});
