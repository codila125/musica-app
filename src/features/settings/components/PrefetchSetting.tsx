import type { ReactElement } from 'react';
import {
  getPrefetchEnabled,
  savePrefetchEnabled,
  subscribeToPrefetchPreference,
} from '@/features/player/prefetch-preferences';
import { PreferenceToggleSetting, type TogglePreference } from './PreferenceToggleSetting';

const PREFETCH_PREFERENCE: TogglePreference = {
  get: getPrefetchEnabled,
  subscribe: subscribeToPrefetchPreference,
  save: savePrefetchEnabled,
};

export function PrefetchSetting(): ReactElement {
  return (
    <PreferenceToggleSetting
      title="Prefetch next song"
      description="Prepare one song ahead on Wi-Fi or Ethernet. Off while repeating."
      subject="prefetch"
      preference={PREFETCH_PREFERENCE}
    />
  );
}
