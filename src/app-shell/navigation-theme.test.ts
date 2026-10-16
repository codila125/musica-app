import { describe, expect, it } from 'bun:test';
import { PALETTES } from '@/shared/palettes';
import { navigationThemeFor } from './navigation-theme';

describe('navigationThemeFor', () => {
  it('paints navigation chrome with the palette colours', () => {
    // Given the Dusk palette
    const palette = PALETTES.dusk;

    // When it becomes a navigation theme
    const theme = navigationThemeFor(palette);

    // Then screens and headers use Dusk
    expect(theme.dark).toBe(true);
    expect(theme.colors.background).toBe(palette.colors.background);
    expect(theme.colors.primary).toBe(palette.colors.accent);
  });
});
