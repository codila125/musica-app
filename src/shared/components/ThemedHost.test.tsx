import { describe, expect, it } from 'bun:test';
import { PALETTES } from '@/shared/palettes';
import { hostThemeFor } from './ThemedHost';

describe('hostThemeFor', () => {
  it('tints native controls with the palette accent in its appearance', () => {
    // Given the dark Dusk palette
    const palette = PALETTES.dusk;

    // When its native host theme is derived
    const theme = hostThemeFor(palette);

    // Then controls render dark with the Dusk accent as their tint
    expect(theme).toEqual({ colorScheme: 'dark', seedColor: palette.colors.accent });
  });
});
