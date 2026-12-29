import * as Updates from 'expo-updates';

/** Development builds have `expo-updates` functions that only throw. */
function canUpdateOverTheAir(): boolean {
  return !__DEV__ && Updates.isEnabled;
}

/** `ready` means an update is on the phone and starts on the next restart. */
export async function downloadOverTheAirUpdate(): Promise<'ready' | 'none'> {
  if (!canUpdateOverTheAir()) return 'none';
  // Launch may have downloaded one already, which needs no connection.
  if (Updates.latestContext.isUpdatePending) return 'ready';

  const found = await Updates.checkForUpdateAsync();
  if (!found.isAvailable && !found.isRollBackToEmbedded) return 'none';

  const fetched = await Updates.fetchUpdateAsync();
  if (fetched.isNew || fetched.isRollBackToEmbedded) return 'ready';
  throw new Error('The available update could not be downloaded');
}

export function restartApp(): Promise<void> {
  return Updates.reloadAsync();
}
