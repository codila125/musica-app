import { createPersistedPreference } from '@/lib/persisted-preference';

const prefetchPreference = createPersistedPreference<boolean>({
  key: 'player.prefetch-enabled',
  fallback: true,
  parse: (stored) => stored !== 'false',
});

export const getPrefetchEnabled: () => boolean = prefetchPreference.get;
export const subscribeToPrefetchPreference: (listener: () => void) => () => void =
  prefetchPreference.subscribe;
export const loadPrefetchEnabled: () => Promise<void> = prefetchPreference.load;
export const savePrefetchEnabled: (value: boolean) => Promise<void> = prefetchPreference.save;
