import { createPersistedPreference } from '@/lib/persisted-preference';

const prefetchPreference = createPersistedPreference<boolean>({
  key: 'player.prefetch-enabled',
  fallback: true,
  parse: (stored) => stored !== 'false',
});

export const getPrefetchEnabled = prefetchPreference.get;
export const subscribeToPrefetchPreference = prefetchPreference.subscribe;
export const loadPrefetchEnabled = prefetchPreference.load;
export const savePrefetchEnabled = prefetchPreference.save;
