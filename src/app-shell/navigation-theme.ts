import type { Theme } from 'expo-router';
import { FONT_FAMILY } from '@/shared/font';
import type { Palette } from '@/shared/palettes';

export function navigationThemeFor({ scheme, colors }: Palette): Theme {
  return {
    dark: scheme === 'dark',
    colors: {
      primary: colors.accent,
      background: colors.background,
      card: colors.backgroundElement,
      text: colors.text,
      border: colors.separator,
      notification: colors.accent,
    },
    fonts: {
      regular: { fontFamily: FONT_FAMILY, fontWeight: '400' },
      medium: { fontFamily: FONT_FAMILY, fontWeight: '500' },
      bold: { fontFamily: FONT_FAMILY, fontWeight: '600' },
      heavy: { fontFamily: FONT_FAMILY, fontWeight: '700' },
    },
  };
}
