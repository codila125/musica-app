/**
 * Renders every Horizon icon from src/shared/palettes.ts. Run after changing
 * a palette's logo colours: `bun run brand:icons` (needs ImageMagick).
 */
import { mkdir } from 'node:fs/promises';

import { PALETTE_NAMES, PALETTES } from '@/shared/palettes';
import { type HorizonLogoOptions, horizonLogoSvg } from './horizon-logo';

const SIZE = 1024;
// Matches the 140-unit tile, so the artwork keeps its mockup proportions.
const TILE_SCALE = SIZE / 140;
// Keeps the artwork inside Android's 66% adaptive-icon safe zone.
const ADAPTIVE_SCALE = 5.5;

const LAYERS: readonly ({ file: string } & Omit<HorizonLogoOptions, 'logo' | 'size'>)[] = [
  { file: 'icon', artworkScale: TILE_SCALE, layers: 'full' },
  { file: 'splash-icon', artworkScale: TILE_SCALE, layers: 'artwork' },
  { file: 'android-icon-foreground', artworkScale: ADAPTIVE_SCALE, layers: 'artwork' },
  { file: 'android-icon-monochrome', artworkScale: ADAPTIVE_SCALE, layers: 'monochrome' },
];

for (const name of PALETTE_NAMES) {
  const directory = `assets/images/icons/${name}`;
  await mkdir(directory, { recursive: true });
  for (const { file, artworkScale, layers } of LAYERS) {
    const svg = horizonLogoSvg({ logo: PALETTES[name].logo, size: SIZE, artworkScale, layers });
    const result = Bun.spawnSync(
      ['magick', '-background', 'none', 'svg:-', `png32:${directory}/${file}.png`],
      {
        stdin: new TextEncoder().encode(svg),
      },
    );
    if (result.exitCode !== 0) {
      throw new Error(`Rendering ${directory}/${file}.png failed: ${result.stderr.toString()}`);
    }
  }
}
