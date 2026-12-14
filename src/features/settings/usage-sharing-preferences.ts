import { createPersistedPreference } from '@/lib/persisted-preference';
import { setUsageSharing } from '@/lib/usage-monitoring';

export type UsageSharingChoice = 'undecided' | 'shared' | 'declined';

// Builds before the first-launch prompt stored a boolean under this key.
const usageSharingPreference = createPersistedPreference<UsageSharingChoice>({
  key: 'privacy.usage-sharing-enabled',
  fallback: 'undecided',
  parse: (stored) => {
    if (stored === 'shared' || stored === 'true') return 'shared';
    if (stored === 'declined' || stored === 'false') return 'declined';
    return 'undecided';
  },
});

export const getUsageSharingChoice: () => UsageSharingChoice = usageSharingPreference.get;
export const subscribeToUsageSharingPreference: (listener: () => void) => () => void =
  usageSharingPreference.subscribe;

/** Only an explicit agreement counts as sharing. */
export function getUsageSharingEnabled(): boolean {
  return usageSharingPreference.get() === 'shared';
}

/** Saves the listener's answer and applies it to usage monitoring straight away. */
export async function saveUsageSharingChoice(choice: UsageSharingChoice): Promise<void> {
  await usageSharingPreference.save(choice);
  await setUsageSharing(choice === 'shared');
}

/** The Settings toggle: on means shared, off means declined. */
export function saveUsageSharingEnabled(isEnabled: boolean): Promise<void> {
  return saveUsageSharingChoice(isEnabled ? 'shared' : 'declined');
}

/** Applies the saved choice at launch and returns it, so the app can ask when it is undecided. */
export async function applySavedUsageSharing(): Promise<UsageSharingChoice> {
  await usageSharingPreference.load();
  const choice = usageSharingPreference.get();
  await setUsageSharing(choice === 'shared');
  return choice;
}
