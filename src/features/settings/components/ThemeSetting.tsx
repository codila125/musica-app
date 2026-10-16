import { type ReactElement, useState } from 'react';

import { SourceRadio } from '@/shared/components/SourceRadio';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useThemePreference } from '@/shared/hooks/use-theme';
import { PALETTE_NAMES, PALETTES, type ThemePreference } from '@/shared/palettes';
import { SETTINGS_STYLES } from '@/shared/settings-styles';
import { saveThemePreference } from '@/shared/theme-preference.store';

const CHOICES: readonly { preference: ThemePreference; label: string }[] = [
  { preference: 'system', label: 'Match system' },
  ...PALETTE_NAMES.map((name) => ({ preference: name, label: PALETTES[name].label })),
];

export function ThemeSetting(): ReactElement {
  const current = useThemePreference();
  const [error, setError] = useState<string | null>(null);

  function handlePressChoice(preference: ThemePreference): void {
    void saveThemePreference(preference)
      .then(() => setError(null))
      .catch((caughtError: unknown) => {
        console.warn('Failed to save theme preference', caughtError);
        setError('Could not save theme. Try again.');
      });
  }

  return (
    <ThemedView type="backgroundElement" style={SETTINGS_STYLES.card}>
      <ThemedText type="smallBold">Theme</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Match system uses Sunset in light mode and Night in dark mode.
      </ThemedText>
      {CHOICES.map(({ preference, label }) => (
        <SourceRadio
          key={preference}
          label={label}
          selected={current === preference}
          disabled={false}
          onPress={() => handlePressChoice(preference)}
        />
      ))}
      {error ? (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      ) : null}
    </ThemedView>
  );
}
