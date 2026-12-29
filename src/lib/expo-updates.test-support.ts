import { mock } from 'bun:test';

type CheckResult = { readonly isAvailable: boolean; readonly isRollBackToEmbedded: boolean };
type FetchResult = { readonly isNew: boolean; readonly isRollBackToEmbedded: boolean };

const NOTHING: CheckResult = { isAvailable: false, isRollBackToEmbedded: false };

/** What the fake `expo-updates` answers with, and how often it was asked. */
export const fakeUpdates = {
  context: { isUpdatePending: false },
  check: async (): Promise<CheckResult> => NOTHING,
  fetch: async (): Promise<FetchResult> => ({ isNew: true, isRollBackToEmbedded: false }),
  reload: async (): Promise<void> => {},
  checkCount: 0,
  fetchCount: 0,
  reloadCount: 0,
};

const initialUpdates = { ...fakeUpdates };

/**
 * Installs the fake, reset to "nothing new". The real module cannot load under Bun. `isEnabled` is a
 * constant in the real one, so it is chosen here rather than changed later.
 */
export function mockExpoUpdates({ isEnabled = true }: { readonly isEnabled?: boolean } = {}): void {
  Object.assign(fakeUpdates, initialUpdates, { context: { isUpdatePending: false } });
  mock.module('expo-updates', () => ({
    isEnabled,
    latestContext: fakeUpdates.context,
    isEmbeddedLaunch: true,
    updateId: null,
    channel: null,
    checkForUpdateAsync: () => {
      fakeUpdates.checkCount += 1;
      return fakeUpdates.check();
    },
    fetchUpdateAsync: () => {
      fakeUpdates.fetchCount += 1;
      return fakeUpdates.fetch();
    },
    reloadAsync: () => {
      fakeUpdates.reloadCount += 1;
      return fakeUpdates.reload();
    },
  }));
}
