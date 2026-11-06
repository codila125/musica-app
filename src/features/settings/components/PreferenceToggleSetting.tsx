import { Button } from '@expo/ui';
import { type ReactElement, useState, useSyncExternalStore } from 'react';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { SETTINGS_STYLES } from '@/shared/settings-styles';

export type TogglePreference = {
  readonly get: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
  readonly save: (value: boolean) => Promise<void>;
};

type PreferenceToggleSettingProps = {
  readonly title: string;
  readonly description: string;
  /** Named in the button, as in "Turn prefetch off". */
  readonly subject: string;
  readonly preference: TogglePreference;
};

/** A Settings card that flips one saved on/off preference. */
export function PreferenceToggleSetting({
  title,
  description,
  subject,
  preference,
}: PreferenceToggleSettingProps): ReactElement {
  const isEnabled = useSyncExternalStore(preference.subscribe, preference.get, preference.get);
  const [error, setError] = useState<string | null>(null);
  return (
    <ThemedView type="backgroundElement" style={SETTINGS_STYLES.card}>
      <ThemedText type="smallBold">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {description}
      </ThemedText>
      <ThemedHost matchContents style={SETTINGS_STYLES.action}>
        <Button
          variant="filled"
          label={isEnabled ? `Turn ${subject} off` : `Turn ${subject} on`}
          onPress={() => {
            void preference
              .save(!isEnabled)
              .then(() => setError(null))
              .catch((caughtError: unknown) => {
                console.warn(`Failed to save ${subject} preference`, caughtError);
                setError('Could not save preference. Try again.');
              });
          }}
        />
      </ThemedHost>
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          {error}
        </ThemedText>
      ) : null}
    </ThemedView>
  );
}
