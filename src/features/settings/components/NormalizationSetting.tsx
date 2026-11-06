import type { ReactElement } from 'react';
import {
  getNormalizationEnabled,
  saveNormalizationEnabled,
  subscribeToNormalizationPreference,
} from '@/features/player/normalization-preferences';
import { PreferenceToggleSetting, type TogglePreference } from './PreferenceToggleSetting';

const NORMALIZATION_PREFERENCE: TogglePreference = {
  get: getNormalizationEnabled,
  subscribe: subscribeToNormalizationPreference,
  save: saveNormalizationEnabled,
};

export function NormalizationSetting(): ReactElement {
  return (
    <PreferenceToggleSetting
      title="Volume normalization"
      description="Turn loud tracks down to an even level using the loudness data from Jellyfin or an OpenSubsonic server. Quiet tracks stay at full volume, and device files play unchanged."
      subject="normalization"
      preference={NORMALIZATION_PREFERENCE}
    />
  );
}
