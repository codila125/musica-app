import { describe, expect, it } from 'bun:test';
import { PALETTES } from '@/shared/palettes';
import { horizonLogoSvg } from './horizon-logo';

const PICTURES = { cloth: 'data:cloth', record: 'data:record', sun: 'data:sun' } as const;

describe('horizonLogoSvg', () => {
  it('draws a sun over the rim of a record and its two grooves for the mark', () => {
    // Given the Night logo colours
    const { logo } = PALETTES.night;

    // When the mark is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, layers: 'mark', pictures: PICTURES });

    // Then the sun and the three arcs keep the approved shapes and colours
    expect(svg).toContain(
      '<path d="M41.02 74.65A29 29 0 0 1 98.98 74.65A196.5 196.5 0 0 0 41.02 74.65Z"/>',
    );
    expect(svg).toContain('stroke-width="5"');
    expect(svg).toContain(`fill="${logo.horizon}"`);
    expect(svg).toContain('d="M23 83.87A191 191 0 0 1 117 83.87"');
    expect(svg).toContain('d="M40 94.56A177 177 0 0 1 100 94.56"');
    expect(svg).toContain('d="M56 106.60A163 163 0 0 1 84 106.60"');
  });

  it('cuts the mark out of the same materials as the app', () => {
    // Given the Dusk logo colours and its pictures
    const { logo } = PALETTES.dusk;

    // When the mark is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, layers: 'mark', pictures: PICTURES });

    // Then its sun and lines are textured
    expect(svg).toContain('href="data:sun"');
    expect(svg).toContain('href="data:record"');
  });

  it('leaves the mark without a tile so the splash background shows', () => {
    // Given the Sunset logo colours
    const { logo } = PALETTES.sunset;

    // When the mark is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, layers: 'mark', pictures: PICTURES });

    // Then the tile colour is not in the picture
    expect(svg).not.toContain(logo.tile);
  });

  it('draws the launcher foreground from the sun and record materials alone', () => {
    // Given the Sunset logo colours and its pictures
    const { logo } = PALETTES.sunset;

    // When the Android foreground is drawn
    const svg = horizonLogoSvg({ logo, size: 432, layers: 'foreground', pictures: PICTURES });

    // Then the cloth behind them is left to the background layer
    expect(svg).toContain('href="data:sun"');
    expect(svg).toContain('href="data:record"');
    expect(svg).not.toContain('href="data:cloth"');
    expect(svg).not.toContain(logo.tile);
  });

  it('covers the whole launcher background with cloth', () => {
    // Given the Night logo colours and its pictures
    const { logo } = PALETTES.night;

    // When the Android background is drawn
    const svg = horizonLogoSvg({ logo, size: 432, layers: 'background', pictures: PICTURES });

    // Then it reaches past the part a launcher shows, for launchers that move the layers
    expect(svg).toContain('viewBox="-35 -35 210 210"');
    expect(svg).toContain('<image href="data:cloth" x="-35" y="-35" width="280"/>');
  });

  it('keeps the launcher sun inside the part every Android icon shape shows', () => {
    // Given Android shows at least the middle 66 of a layer's 108 units
    const { logo } = PALETTES.dusk;

    // When the Android foreground is drawn
    const svg = horizonLogoSvg({ logo, size: 432, layers: 'foreground', pictures: PICTURES });

    // Then the 140-unit tile fills the 72 units in the middle, which puts the sun well inside
    expect(svg).toContain('viewBox="-35 -35 210 210"');
  });

  it('draws the themed icon in one colour with see-through grooves', () => {
    // Given the Dusk logo colours
    const { logo } = PALETTES.dusk;

    // When the monochrome layer is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, layers: 'monochrome' });

    // Then no logo colour is used and the grooves are cut out of the record
    expect(svg).not.toContain(logo.sun);
    expect(svg).not.toContain(logo.horizon);
    expect(svg).toContain('mask="url(#grooves)"');
  });

  it('builds the full icon from the materials over the whole square', () => {
    // Given the Night logo colours and its pictures
    const { logo } = PALETTES.night;

    // When the full icon is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, layers: 'full', pictures: PICTURES });

    // Then every material is used and no corner is left transparent
    expect(svg).toContain('href="data:cloth"');
    expect(svg).toContain('href="data:record"');
    expect(svg).toContain('href="data:sun"');
    expect(svg).toContain(`<rect x="-35" y="-35" width="210" height="210" fill="${logo.tile}"/>`);
  });
});
