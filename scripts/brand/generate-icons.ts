/**
 * Renders every Horizon icon from src/shared/palettes.ts and the materials.
 * Run after changing a palette's logo colours: `bun run brand:icons`. Bun's
 * own web view does the drawing, which needs macOS.
 */
import { mkdir } from 'node:fs/promises';

import { SPLASH_MARK_SIZE } from '@/features/launch/splash-mark';
import { PALETTE_NAMES, PALETTES, type PaletteName } from '@/shared/palettes';
import { type HorizonLogoOptions, horizonLogoSvg, type LogoPictures } from './horizon-logo';

const SIZE = 1024;
/** Pixels per point. */
const SHARPEST_SCREEN = 4;
const LAYER_SIZE = 108 * SHARPEST_SCREEN;

async function pictureUrl(name: PaletteName, file: string): Promise<string> {
  const picture = Bun.file(`assets/images/materials/${name}/${file}.webp`);
  return `data:image/webp;base64,${Buffer.from(await picture.arrayBuffer()).toString('base64')}`;
}

async function picturesFor(name: PaletteName): Promise<LogoPictures> {
  const [cloth, record, sun] = await Promise.all(
    (['cloth', 'arc', 'sun'] as const).map((file) => pictureUrl(name, file)),
  );
  if (!cloth || !record || !sun) throw new Error(`The ${name} materials are incomplete`);
  return { cloth, record, sun };
}

/** Draws on a canvas rather than taking a screenshot, which would lose transparency. */
async function renderPng(view: Bun.WebView, options: HorizonLogoOptions): Promise<Uint8Array> {
  const { size } = options;
  const svg = Buffer.from(horizonLogoSvg(options)).toString('base64');
  const source = `data:image/svg+xml;base64,${svg}`;
  const url = await view.evaluate<string>(`(async () => {
    const image = new Image();
    image.src = ${JSON.stringify(source)};
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = ${size};
    canvas.getContext('2d').drawImage(image, 0, 0, ${size}, ${size});
    return canvas.toDataURL('image/png');
  })()`);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

await using view = new Bun.WebView({ width: SIZE, height: SIZE });
await view.navigate('about:blank');

for (const name of PALETTE_NAMES) {
  const directory = `assets/images/icons/${name}`;
  await mkdir(directory, { recursive: true });
  const base = { logo: PALETTES[name].logo, pictures: await picturesFor(name) };
  const icons: Readonly<Record<string, HorizonLogoOptions>> = {
    icon: { ...base, size: SIZE, layers: 'full' },
    'splash-icon': { ...base, size: SPLASH_MARK_SIZE * SHARPEST_SCREEN, layers: 'mark' },
    'android-icon-background': { ...base, size: LAYER_SIZE, layers: 'background' },
    'android-icon-foreground': { ...base, size: LAYER_SIZE, layers: 'foreground' },
    'android-icon-monochrome': { ...base, size: LAYER_SIZE, layers: 'monochrome' },
  };
  for (const [file, options] of Object.entries(icons)) {
    await Bun.write(`${directory}/${file}.png`, await renderPng(view, options));
  }
}
