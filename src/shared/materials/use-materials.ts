import { usePalette } from '@/shared/hooks/use-theme';
import type { PaletteName } from '@/shared/palettes';

import type { GlyphName } from './glyph-names';
import { GLYPHS as DUSK_GLYPHS } from './glyphs.dusk';
import { GLYPHS as NIGHT_GLYPHS } from './glyphs.night';
import { GLYPHS as SUNSET_GLYPHS } from './glyphs.sunset';
import { MATERIALS, type MaterialName } from './materials';

type GlyphSources = Readonly<Record<GlyphName, number>>;

const GLYPHS: Readonly<Record<PaletteName, GlyphSources>> = {
  sunset: SUNSET_GLYPHS,
  dusk: DUSK_GLYPHS,
  night: NIGHT_GLYPHS,
};

export function useMaterials(): Readonly<Record<MaterialName, number>> {
  return MATERIALS[usePalette().name];
}

export function useGlyphs(): GlyphSources {
  return GLYPHS[usePalette().name];
}
