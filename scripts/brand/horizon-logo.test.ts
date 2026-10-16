import { describe, expect, it } from 'bun:test';
import { PALETTES } from '@/shared/palettes';
import { horizonLogoSvg } from './horizon-logo';

describe('horizonLogoSvg', () => {
  it('fills the canvas with the tile colour for a full icon', () => {
    // Given the Dusk logo colours
    const { logo } = PALETTES.dusk;

    // When a full-bleed icon is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, artworkScale: 7, layers: 'full' });

    // Then the background is the Dusk tile
    expect(svg).toContain(`<rect width="1024" height="1024" fill="${logo.tile}"/>`);
  });

  it('draws only the sun and horizon for a transparent foreground', () => {
    // Given the Night logo colours
    const { logo } = PALETTES.night;

    // When a foreground layer is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, artworkScale: 6, layers: 'artwork' });

    // Then there is no tile behind the Night sun
    expect(svg).not.toContain(logo.tile);
    expect(svg).toContain(`fill="${logo.sun}"`);
  });

  it('draws a single-colour silhouette for monochrome icons', () => {
    // Given the Sunset logo colours
    const { logo } = PALETTES.sunset;

    // When a monochrome layer is drawn
    const svg = horizonLogoSvg({ logo, size: 1024, artworkScale: 6, layers: 'monochrome' });

    // Then neither the sun nor horizon colour appears
    expect(svg).not.toContain(logo.sun);
    expect(svg).not.toContain(logo.horizon);
  });
});
