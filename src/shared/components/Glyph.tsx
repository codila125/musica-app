import type { ReactElement } from 'react';
import { Picture } from '@/shared/components/Picture';

import { useTheme } from '@/shared/hooks/use-theme';
import type { GlyphName } from '@/shared/materials/glyph-names';
import { useGlyphs } from '@/shared/materials/use-materials';
import type { ThemeColor } from '@/shared/theme';

type GlyphProps = {
  readonly name: GlyphName;
  readonly size?: number;
  readonly color?: ThemeColor;
  readonly testID?: string;
};

/** An icon with the theme's grain in it. The filled heart keeps the sun's own colours. */
export function Glyph({ name, size = 24, color = 'text', testID }: GlyphProps): ReactElement {
  const theme = useTheme();
  const glyphs = useGlyphs();
  return (
    <Picture
      testID={testID}
      source={glyphs[name]}
      tintColor={name === 'favorite-filled' ? undefined : theme[color]}
      contentFit="contain"
      style={{ width: size, height: size }}
    />
  );
}
