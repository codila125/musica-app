import type { ReactElement } from 'react';

import {
  getUsageSharingEnabled,
  saveUsageSharingEnabled,
  subscribeToUsageSharingPreference,
} from '@/features/settings/usage-sharing-preferences';
import { SettingsCard } from '@/shared/components/SettingsCard';

import { PreferenceToggle, type TogglePreference } from './PreferenceToggle';

const USAGE_SHARING: TogglePreference = {
  get: getUsageSharingEnabled,
  subscribe: subscribeToUsageSharingPreference,
  save: saveUsageSharingEnabled,
};

export function PrivacyCard(): ReactElement {
  return (
    <SettingsCard label="Privacy">
      <PreferenceToggle
        title="Share usage and crash data"
        detail="Anonymous. Never includes your server, logins or what you play"
        preference={USAGE_SHARING}
      />
    </SettingsCard>
  );
}
