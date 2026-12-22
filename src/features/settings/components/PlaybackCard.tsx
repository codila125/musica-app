import { type ReactElement, useEffect } from 'react';

import {
  getNormalizationEnabled,
  saveNormalizationEnabled,
  subscribeToNormalizationPreference,
} from '@/features/player/normalization-preferences';
import {
  getPrefetchEnabled,
  savePrefetchEnabled,
  subscribeToPrefetchPreference,
} from '@/features/player/prefetch-preferences';
import {
  getOnlineLyricsEnabled,
  loadOnlineLyricsEnabled,
  saveOnlineLyricsEnabled,
  subscribeToOnlineLyricsPreference,
} from '@/lib/online-lyrics-preference';
import { SettingsCard } from '@/shared/components/SettingsCard';

import { PreferenceToggle, type TogglePreference } from './PreferenceToggle';

const NORMALIZATION: TogglePreference = {
  get: getNormalizationEnabled,
  subscribe: subscribeToNormalizationPreference,
  save: saveNormalizationEnabled,
};

const PREFETCH: TogglePreference = {
  get: getPrefetchEnabled,
  subscribe: subscribeToPrefetchPreference,
  save: savePrefetchEnabled,
};

const ONLINE_LYRICS: TogglePreference = {
  get: getOnlineLyricsEnabled,
  subscribe: subscribeToOnlineLyricsPreference,
  save: saveOnlineLyricsEnabled,
};

export function PlaybackCard(): ReactElement {
  useEffect(() => {
    void loadOnlineLyricsEnabled();
  }, []);

  return (
    <SettingsCard label="Playback">
      <PreferenceToggle
        title="Even out volume"
        detail="Turns loud songs down using your server’s loudness data"
        preference={NORMALIZATION}
      />
      <PreferenceToggle
        title="Prepare the next song"
        detail="Loads one song ahead on Wi-Fi"
        preference={PREFETCH}
      />
      <PreferenceToggle
        title="Find lyrics online"
        detail="Sends the title and artist to lrclib.net when your server has none"
        preference={ONLINE_LYRICS}
      />
    </SettingsCard>
  );
}
