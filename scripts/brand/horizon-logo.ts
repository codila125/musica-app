import type { Palette } from '@/shared/palettes';

/** The materials the logo is cut from, as URLs the drawing can embed. */
export type LogoPictures = {
  readonly cloth: string;
  readonly record: string;
  readonly sun: string;
};

export type HorizonLogoOptions = {
  readonly logo: Palette['logo'];
  readonly size: number;
} & (
  | { readonly layers: 'monochrome' }
  | {
      readonly layers: 'mark' | 'foreground' | 'background' | 'full';
      readonly pictures: LogoPictures;
    }
);

// A sun rising over the edge of a record, on a 140-unit grid. All arcs share the record's centre.
const GRID = 140;
const CENTER_X = GRID / 2;
const RIM_Y = 78;
const RECORD_RADIUS = 191;
const CENTER_Y = RIM_Y + RECORD_RADIUS;
const SUN_RADIUS = 29;
const SUN_GAP = 5.5;
/** The textured record has a dark rim of its own, so the sun can sit closer. */
const TEXTURED_SUN_GAP = 3.5;

const MARK_STROKE = 5;
const MARK_ARCS = [
  { inset: 0, halfWidth: 47 },
  { inset: 14, halfWidth: 30 },
  { inset: 28, halfWidth: 14 },
] as const;
/** Moves the mark up a little, so what is drawn is centred rather than its grid. */
const MARK_VIEW = `0 7 ${GRID} ${GRID}`;

const GROOVE_STROKE = 4.5;
const GROOVE_INSETS = [16, 32, 48, 64, 80, 96] as const;
/** Android shows the middle 72 of a layer's 108 units: there the tile fits exactly. */
const ADAPTIVE_VIEW = '-35 -35 210 210';
const EVERYWHERE = 'x="-35" y="-35" width="210" height="210"';

/** The record picture is 1080 wide, 760 tall, and its rim peaks 26 below the top. */
const RECORD_PICTURE = { width: 1080, height: 760, rim: 26 } as const;
/** Trims the black that surrounds the record in its picture. */
const RIM_TRIM = 0.4;
/** How strongly the record shows through the mark's lines, which keep the logo's colour. */
const LINE_TEXTURE = 0.55;

function arc(inset: number, halfWidth: number): string {
  const radius = RECORD_RADIUS - inset;
  const y = (CENTER_Y - Math.sqrt(radius ** 2 - halfWidth ** 2)).toFixed(2);
  return `<path d="M${CENTER_X - halfWidth} ${y}A${radius} ${radius} 0 0 1 ${CENTER_X + halfWidth} ${y}"/>`;
}

/** A circle whose lower side is cut along the record's curve, `gap` above the rim. */
function sunPath(gap: number): string {
  const cutRadius = RECORD_RADIUS + gap;
  const distance = CENTER_Y - (RIM_Y - gap + 1);
  const rise = (cutRadius ** 2 - SUN_RADIUS ** 2 + distance ** 2) / (2 * distance);
  const halfWidth = Math.sqrt(cutRadius ** 2 - rise ** 2);
  const left = (CENTER_X - halfWidth).toFixed(2);
  const right = (CENTER_X + halfWidth).toFixed(2);
  const y = (CENTER_Y - rise).toFixed(2);
  return `M${left} ${y}A${SUN_RADIUS} ${SUN_RADIUS} 0 0 1 ${right} ${y}A${cutRadius} ${cutRadius} 0 0 0 ${left} ${y}Z`;
}

function sunPicture(gap: number, picture: string): string {
  const box = `x="${CENTER_X - SUN_RADIUS * 1.6}" y="${RIM_Y - SUN_RADIUS * 2}" width="${SUN_RADIUS * 3.2}" height="${SUN_RADIUS * 3.2}"`;
  return `<clipPath id="sun"><path d="${sunPath(gap)}"/></clipPath><image href="${picture}" ${box} clip-path="url(#sun)"/>`;
}

/** The record picture, `width` wide, with its rim where the logo has it. */
function recordPicture(picture: string, width: number): string {
  const scale = width / RECORD_PICTURE.width;
  return `<image href="${picture}" x="${CENTER_X - width / 2}" y="${RIM_Y - RECORD_PICTURE.rim * scale}" width="${width}" height="${RECORD_PICTURE.height * scale}"/>`;
}

function mark({ horizon }: Palette['logo'], pictures: LogoPictures): string {
  const arcs = MARK_ARCS.map(({ inset, halfWidth }) => arc(inset, halfWidth)).join('');
  return [
    sunPicture(SUN_GAP, pictures.sun),
    `<mask id="lines" maskUnits="userSpaceOnUse" ${EVERYWHERE}><g fill="none" stroke="#fff" stroke-width="${MARK_STROKE}" stroke-linecap="round">${arcs}</g></mask>`,
    `<g mask="url(#lines)"><rect ${EVERYWHERE} fill="${horizon}"/><g opacity="${LINE_TEXTURE}" style="mix-blend-mode:hard-light">${recordPicture(pictures.record, GRID * 1.5)}</g></g>`,
  ].join('');
}

/** The record runs past the layer's edges, so every launcher shape cuts it cleanly. */
function monochromeLayer(color: string): string {
  const grooves = GROOVE_INSETS.map(
    (inset) => `<circle cx="${CENTER_X}" cy="${CENTER_Y}" r="${RECORD_RADIUS - inset}"/>`,
  ).join('');
  return `<mask id="grooves" maskUnits="userSpaceOnUse" ${EVERYWHERE}><rect ${EVERYWHERE} fill="#fff"/><g fill="none" stroke="#000" stroke-width="${GROOVE_STROKE}">${grooves}</g></mask><path d="${sunPath(SUN_GAP)}" fill="${color}"/><circle cx="${CENTER_X}" cy="${CENTER_Y}" r="${RECORD_RADIUS}" fill="${color}" mask="url(#grooves)"/>`;
}

function clothTile(tile: string, cloth: string): string {
  return `<rect ${EVERYWHERE} fill="${tile}"/><image href="${cloth}" x="-35" y="-35" width="${GRID * 2}"/>`;
}

/** The wider record behind fills the edges that only show when a launcher moves the layer. */
function sunAndRecord({ sun, record }: LogoPictures): string {
  return [
    sunPicture(TEXTURED_SUN_GAP, sun),
    `<clipPath id="record"><circle cx="${CENTER_X}" cy="${CENTER_Y}" r="${RECORD_RADIUS - RIM_TRIM}"/></clipPath>`,
    `<g clip-path="url(#record)">${recordPicture(record, GRID * 1.5)}${recordPicture(record, GRID)}</g>`,
  ].join('');
}

function drawing(options: HorizonLogoOptions): { readonly view: string; readonly body: string } {
  const { logo } = options;
  switch (options.layers) {
    case 'mark':
      return { view: MARK_VIEW, body: mark(logo, options.pictures) };
    case 'background':
      return { view: ADAPTIVE_VIEW, body: clothTile(logo.tile, options.pictures.cloth) };
    case 'foreground':
      return { view: ADAPTIVE_VIEW, body: sunAndRecord(options.pictures) };
    case 'monochrome':
      // Android only reads the alpha of this layer, so any opaque colour works.
      return { view: ADAPTIVE_VIEW, body: monochromeLayer(logo.tile) };
    case 'full':
      return {
        view: `0 0 ${GRID} ${GRID}`,
        body: clothTile(logo.tile, options.pictures.cloth) + sunAndRecord(options.pictures),
      };
  }
}

export function horizonLogoSvg(options: HorizonLogoOptions): string {
  const { view, body } = drawing(options);
  const { size } = options;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${view}">${body}</svg>`;
}
