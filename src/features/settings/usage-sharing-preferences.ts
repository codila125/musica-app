import { createPersistedPreference } from '@/lib/persisted-preference';
import { setUsageSharing } from '@/lib/usage-monitoring';

const usageSharingPreference = createPersistedPreference<boolean>({
  key: 'privacy.usage-sharing-enabled',
  fallback: true,
  parse: (stored) => stored !== 'false',
});

export const getUsageSharingEnabled: () => boolean = usageSharingPreference.get;
export const subscribeToUsageSharingPreference: (listener: () => void) => () => void =
  usageSharingPreference.subscribe;

/** Saves the listener's choice and applies it to usage monitoring straight away. */
export async function saveUsageSharingEnabled(isEnabled: boolean): Promise<void> {
  await usageSharingPreference.save(isEnabled);
  await setUsageSharing(isEnabled);
}

/** Applies the saved choice at launch, so a withdrawal survives restarts and reinstalls of updates. */
export async function applySavedUsageSharing(): Promise<void> {
  await usageSharingPreference.load();
  await setUsageSharing(usageSharingPreference.get());
}
