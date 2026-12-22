import { type ReactElement, useSyncExternalStore } from 'react';

import { saveSetting } from '@/features/settings/save-setting';
import { SettingsRow } from '@/shared/components/SettingsCard';
import { Switch } from '@/shared/components/Switch';

export type TogglePreference = {
  readonly get: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
  readonly save: (value: boolean) => Promise<void>;
};

type PreferenceToggleProps = {
  readonly title: string;
  readonly detail: string;
  readonly preference: TogglePreference;
};

/** A Settings row that flips one saved on/off preference. */
export function PreferenceToggle({
  title,
  detail,
  preference,
}: PreferenceToggleProps): ReactElement {
  const isEnabled = useSyncExternalStore(preference.subscribe, preference.get, preference.get);
  return (
    <SettingsRow title={title} detail={detail}>
      <Switch
        label={title}
        value={isEnabled}
        onValueChange={(value) => void saveSetting(title, () => preference.save(value))}
      />
    </SettingsRow>
  );
}
