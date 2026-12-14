import { createPersistedPreference } from '@/lib/persisted-preference';

const normalizationPreference = createPersistedPreference<boolean>({
  key: 'player.normalization-enabled',
  fallback: true,
  parse: (stored) => stored !== 'false',
});

export const getNormalizationEnabled: () => boolean = normalizationPreference.get;
export const subscribeToNormalizationPreference: (listener: () => void) => () => void =
  normalizationPreference.subscribe;
export const loadNormalizationEnabled: () => Promise<void> = normalizationPreference.load;
export const saveNormalizationEnabled: (value: boolean) => Promise<void> =
  normalizationPreference.save;
