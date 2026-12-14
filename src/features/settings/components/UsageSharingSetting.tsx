import type { ReactElement } from 'react';
import {
  getUsageSharingEnabled,
  saveUsageSharingEnabled,
  subscribeToUsageSharingPreference,
} from '@/features/settings/usage-sharing-preferences';
import { PreferenceToggleSetting, type TogglePreference } from './PreferenceToggleSetting';

const USAGE_SHARING_PREFERENCE: TogglePreference = {
  get: getUsageSharingEnabled,
  subscribe: subscribeToUsageSharingPreference,
  save: saveUsageSharingEnabled,
};

export function UsageSharingSetting(): ReactElement {
  return (
    <PreferenceToggleSetting
      title="Share usage and crash data"
      description="Sends anonymous launch times, screen load times, crashes and errors to Expo (EAS Observe) so problems can be found and fixed — never server addresses, logins or what you listen to. Turning it off stops collection and deletes data not yet sent."
      subject="sharing"
      preference={USAGE_SHARING_PREFERENCE}
    />
  );
}
