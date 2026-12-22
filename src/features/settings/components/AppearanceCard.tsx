import { type ReactElement, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { saveSetting } from '@/features/settings/save-setting';
import { revealTheme, type ThemeReveal } from '@/features/settings/theme-reveal.store';
import { SettingsCard, SettingsRow } from '@/shared/components/SettingsCard';
import { Switch } from '@/shared/components/Switch';
import { usePalette, useThemePreference } from '@/shared/hooks/use-theme';
import { PALETTE_NAMES, type PaletteName, type ThemePreference } from '@/shared/palettes';
import { saveThemePreference } from '@/shared/theme-preference.store';

import { ThemeSwatch } from './ThemeSwatch';

const SWATCH_GAP = 14;

function savePreference(preference: ThemePreference): Promise<void> {
  return saveSetting('theme', () => saveThemePreference(preference));
}

export function AppearanceCard(): ReactElement {
  const preference = useThemePreference();
  const shownPalette = usePalette().name;
  const [rowWidth, setRowWidth] = useState(0);
  const gaps = SWATCH_GAP * (PALETTE_NAMES.length - 1);
  const swatchWidth = Math.max(0, (rowWidth - gaps) / PALETTE_NAMES.length);

  const handleSelect = (paletteName: PaletteName, origin: ThemeReveal['origin']): void => {
    const apply = (): Promise<void> => savePreference(paletteName);
    if (paletteName === shownPalette) void apply();
    else revealTheme({ paletteName, origin, apply });
  };

  return (
    <SettingsCard label="Appearance">
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Theme"
        onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
        style={styles.swatches}
      >
        {PALETTE_NAMES.map((paletteName) => (
          <ThemeSwatch
            key={paletteName}
            paletteName={paletteName}
            width={swatchWidth}
            isSelected={paletteName === shownPalette}
            onSelect={(centre) => handleSelect(paletteName, centre)}
          />
        ))}
      </View>
      <SettingsRow title="Match system" detail="Sunset by day, Night in dark mode">
        <Switch
          label="Match system"
          value={preference === 'system'}
          onValueChange={(isMatching) => void savePreference(isMatching ? 'system' : shownPalette)}
        />
      </SettingsRow>
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  swatches: {
    flexDirection: 'row',
    gap: SWATCH_GAP,
    paddingTop: 12,
    paddingBottom: 14,
  },
});
