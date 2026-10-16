import { Button } from '@expo/ui';
import { type ReactElement, useState, useSyncExternalStore } from 'react';
import {
  getPrefetchEnabled,
  savePrefetchEnabled,
  subscribeToPrefetchPreference,
} from '@/features/player/prefetch-preferences';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { SETTINGS_STYLES } from '@/shared/settings-styles';

export function PrefetchSetting(): ReactElement {
  const isEnabled = useSyncExternalStore(
    subscribeToPrefetchPreference,
    getPrefetchEnabled,
    getPrefetchEnabled,
  );
  const [error, setError] = useState<string | null>(null);
  return (
    <ThemedView type="backgroundElement" style={SETTINGS_STYLES.card}>
      <ThemedText type="smallBold">Prefetch next song</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Prepare one compressed song ahead on Wi-Fi or Ethernet. Off while repeating. Playback cache
        is limited to 64 MiB.
      </ThemedText>
      <ThemedHost matchContents style={SETTINGS_STYLES.action}>
        <Button
          variant="filled"
          label={isEnabled ? 'Turn prefetch off' : 'Turn prefetch on'}
          onPress={() => {
            void savePrefetchEnabled(!isEnabled)
              .then(() => setError(null))
              .catch((caughtError: unknown) => {
                console.warn('Failed to save prefetch preference', caughtError);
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
