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
    arc: require('@/assets/images/materials/sunset/arc.jpg'),
    cloth: require('@/assets/images/materials/sunset/cloth.jpg'),
    danger: require('@/assets/images/materials/sunset/danger.jpg'),
    disc: require('@/assets/images/materials/sunset/disc.jpg'),
    fleck: require('@/assets/images/materials/sunset/fleck.png'),
    line: require('@/assets/images/materials/sunset/line.png'),
    muted: require('@/assets/images/materials/sunset/muted.jpg'),
    outline: require('@/assets/images/materials/sunset/outline.jpg'),
    play: require('@/assets/images/materials/sunset/play.jpg'),
    primary: require('@/assets/images/materials/sunset/primary.jpg'),
    rail: require('@/assets/images/materials/sunset/rail.jpg'),
    raised: require('@/assets/images/materials/sunset/raised.jpg'),
    record: require('@/assets/images/materials/sunset/record.jpg'),
    sunSmall: require('@/assets/images/materials/sunset/sun-small.jpg'),
    sun: require('@/assets/images/materials/sunset/sun.jpg'),
    surface: require('@/assets/images/materials/sunset/surface.jpg'),
  },
  dusk: {
    arc: require('@/assets/images/materials/dusk/arc.jpg'),
    cloth: require('@/assets/images/materials/dusk/cloth.jpg'),
    danger: require('@/assets/images/materials/dusk/danger.jpg'),
    disc: require('@/assets/images/materials/dusk/disc.jpg'),
    fleck: require('@/assets/images/materials/dusk/fleck.png'),
    line: require('@/assets/images/materials/dusk/line.png'),
    muted: require('@/assets/images/materials/dusk/muted.jpg'),
    outline: require('@/assets/images/materials/dusk/outline.jpg'),
    play: require('@/assets/images/materials/dusk/play.jpg'),
    primary: require('@/assets/images/materials/dusk/primary.jpg'),
    rail: require('@/assets/images/materials/dusk/rail.jpg'),
    raised: require('@/assets/images/materials/dusk/raised.jpg'),
    record: require('@/assets/images/materials/dusk/record.jpg'),
    sunSmall: require('@/assets/images/materials/dusk/sun-small.jpg'),
    sun: require('@/assets/images/materials/dusk/sun.jpg'),
    surface: require('@/assets/images/materials/dusk/surface.jpg'),
  },
  night: {
    arc: require('@/assets/images/materials/night/arc.jpg'),
    cloth: require('@/assets/images/materials/night/cloth.jpg'),
    danger: require('@/assets/images/materials/night/danger.jpg'),
    disc: require('@/assets/images/materials/night/disc.jpg'),
    fleck: require('@/assets/images/materials/night/fleck.png'),
    line: require('@/assets/images/materials/night/line.png'),
    muted: require('@/assets/images/materials/night/muted.jpg'),
    outline: require('@/assets/images/materials/night/outline.jpg'),
    play: require('@/assets/images/materials/night/play.jpg'),
    primary: require('@/assets/images/materials/night/primary.jpg'),
    rail: require('@/assets/images/materials/night/rail.jpg'),
    raised: require('@/assets/images/materials/night/raised.jpg'),
    record: require('@/assets/images/materials/night/record.jpg'),
    sunSmall: require('@/assets/images/materials/night/sun-small.jpg'),
    sun: require('@/assets/images/materials/night/sun.jpg'),
    surface: require('@/assets/images/materials/night/surface.jpg'),
  },
};
