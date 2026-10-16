import type { Palette } from '@/shared/palettes';

export type LogoLayers = 'full' | 'artwork' | 'monochrome';

export type HorizonLogoOptions = {
  readonly logo: Palette['logo'];
  readonly size: number;
  /** Pixels per unit of the 140-unit logo grid. */
  readonly artworkScale: number;
  readonly layers: LogoLayers;
};

// Centre of the sun-and-waves artwork on the 140-unit grid.
const ARTWORK_CENTER = { x: 70, y: 74.5 } as const;
const SUN = { left: 35, right: 105, baseline: 75, radius: 35 } as const;
const HORIZON_STROKE = 4;
const HORIZON_LINES = [
  { from: 24, to: 116, y: 75 },
  { from: 42, to: 98, y: 92 },
  { from: 58, to: 82, y: 107 },
] as const;

type Canvas = { readonly half: number; readonly scale: number };

function toPixels({ half, scale }: Canvas, x: number, y: number): { x: number; y: number } {
  return { x: half + (x - ARTWORK_CENTER.x) * scale, y: half + (y - ARTWORK_CENTER.y) * scale };
}

// Coordinates are resolved to pixels and horizon lines drawn as filled pills:
// ImageMagick's SVG renderer ignores stroke widths.
function artwork(canvas: Canvas, sun: string, horizon: string): string {
  const left = toPixels(canvas, SUN.left, SUN.baseline);
  const right = toPixels(canvas, SUN.right, SUN.baseline);
  const radius = SUN.radius * canvas.scale;
  const thickness = HORIZON_STROKE * canvas.scale;
  const lines = HORIZON_LINES.map(({ from, to, y }) => {
    const start = toPixels(canvas, from - HORIZON_STROKE / 2, y - HORIZON_STROKE / 2);
    const width = (to - from + HORIZON_STROKE) * canvas.scale;
    return `<rect x="${start.x}" y="${start.y}" width="${width}" height="${thickness}" rx="${thickness / 2}" fill="${horizon}"/>`;
  }).join('');
  return `<path d="M${left.x} ${left.y} A${radius} ${radius} 0 0 1 ${right.x} ${right.y} Z" fill="${sun}"/>${lines}`;
}

export function horizonLogoSvg({ logo, size, artworkScale, layers }: HorizonLogoOptions): string {
  const canvas = { half: size / 2, scale: artworkScale };
  // Android only reads the alpha of monochrome icons, so any opaque colour works.
  const body =
    layers === 'monochrome'
      ? artwork(canvas, logo.tile, logo.tile)
      : artwork(canvas, logo.sun, logo.horizon);
  const background =
    layers === 'full' ? `<rect width="${size}" height="${size}" fill="${logo.tile}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${background}${body}</svg>`;
}
