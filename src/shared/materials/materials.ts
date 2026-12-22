import type { PaletteName } from '@/shared/palettes';

/**
 * Prepared pictures of each theme's materials. Surfaces already have their
 * colour washed over the texture, so words stay readable on top.
 */
export type MaterialName =
  | 'arc'
  | 'cloth'
  | 'danger'
  | 'disc'
  | 'fleck'
  | 'line'
  | 'muted'
  | 'outline'
  | 'play'
  | 'primary'
  | 'rail'
  | 'raised'
  | 'record'
  | 'sunSmall'
  | 'sun'
  | 'surface';

export const MATERIALS: Readonly<Record<PaletteName, Readonly<Record<MaterialName, number>>>> = {
  sunset: {
    arc: require('@/assets/images/materials/sunset/arc.webp'),
    cloth: require('@/assets/images/materials/sunset/cloth.webp'),
    danger: require('@/assets/images/materials/sunset/danger.webp'),
    disc: require('@/assets/images/materials/sunset/disc.webp'),
    fleck: require('@/assets/images/materials/sunset/fleck.webp'),
    line: require('@/assets/images/materials/sunset/line.webp'),
    muted: require('@/assets/images/materials/sunset/muted.webp'),
    outline: require('@/assets/images/materials/sunset/outline.webp'),
    play: require('@/assets/images/materials/sunset/play.webp'),
    primary: require('@/assets/images/materials/sunset/primary.webp'),
    rail: require('@/assets/images/materials/sunset/rail.webp'),
    raised: require('@/assets/images/materials/sunset/raised.webp'),
    record: require('@/assets/images/materials/sunset/record.webp'),
    sunSmall: require('@/assets/images/materials/sunset/sun-small.webp'),
    sun: require('@/assets/images/materials/sunset/sun.webp'),
    surface: require('@/assets/images/materials/sunset/surface.webp'),
  },
  dusk: {
    arc: require('@/assets/images/materials/dusk/arc.webp'),
    cloth: require('@/assets/images/materials/dusk/cloth.webp'),
    danger: require('@/assets/images/materials/dusk/danger.webp'),
    disc: require('@/assets/images/materials/dusk/disc.webp'),
    fleck: require('@/assets/images/materials/dusk/fleck.webp'),
    line: require('@/assets/images/materials/dusk/line.webp'),
    muted: require('@/assets/images/materials/dusk/muted.webp'),
    outline: require('@/assets/images/materials/dusk/outline.webp'),
    play: require('@/assets/images/materials/dusk/play.webp'),
    primary: require('@/assets/images/materials/dusk/primary.webp'),
    rail: require('@/assets/images/materials/dusk/rail.webp'),
    raised: require('@/assets/images/materials/dusk/raised.webp'),
    record: require('@/assets/images/materials/dusk/record.webp'),
    sunSmall: require('@/assets/images/materials/dusk/sun-small.webp'),
    sun: require('@/assets/images/materials/dusk/sun.webp'),
    surface: require('@/assets/images/materials/dusk/surface.webp'),
  },
  night: {
    arc: require('@/assets/images/materials/night/arc.webp'),
    cloth: require('@/assets/images/materials/night/cloth.webp'),
    danger: require('@/assets/images/materials/night/danger.webp'),
    disc: require('@/assets/images/materials/night/disc.webp'),
    fleck: require('@/assets/images/materials/night/fleck.webp'),
    line: require('@/assets/images/materials/night/line.webp'),
    muted: require('@/assets/images/materials/night/muted.webp'),
    outline: require('@/assets/images/materials/night/outline.webp'),
    play: require('@/assets/images/materials/night/play.webp'),
    primary: require('@/assets/images/materials/night/primary.webp'),
    rail: require('@/assets/images/materials/night/rail.webp'),
    raised: require('@/assets/images/materials/night/raised.webp'),
    record: require('@/assets/images/materials/night/record.webp'),
    sunSmall: require('@/assets/images/materials/night/sun-small.webp'),
    sun: require('@/assets/images/materials/night/sun.webp'),
    surface: require('@/assets/images/materials/night/surface.webp'),
  },
};
