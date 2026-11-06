import { createPersistedPreference } from '@/lib/persisted-preference';

const normalizationPreference = createPersistedPreference<boolean>({
  key: 'player.normalization-enabled',
  fallback: true,
  parse: (stored) => stored !== 'false',
});

export const getNormalizationEnabled = normalizationPreference.get;
export const subscribeToNormalizationPreference = normalizationPreference.subscribe;
export const loadNormalizationEnabled = normalizationPreference.load;
export const saveNormalizationEnabled = normalizationPreference.save;
