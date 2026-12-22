import type { GlyphName } from '@/shared/materials/glyph-names';

type NavIconMotion = 'rise' | 'land' | 'draw' | 'drop' | 'turn';

export type NavIconPart = {
  readonly glyph: GlyphName;
  /** Drawn instead while the tab is current. */
  readonly currentGlyph?: GlyphName;
  readonly motion: NavIconMotion;
  /** Its place among parts that move one after another. */
  readonly order: number;
};

export type NavTab = {
  /** The route in `src/app` it opens. */
  readonly route: string;
  readonly label: string;
  /** The part that stays still, when there is one. */
  readonly base?: GlyphName;
  readonly parts: readonly NavIconPart[];
};

export const NAV_TABS: readonly NavTab[] = [
  {
    route: '(home)',
    label: 'Home',
    base: 'nav-home-base',
    parts: [{ glyph: 'nav-home-a', currentGlyph: 'nav-home-a-on', motion: 'rise', order: 0 }],
  },
  {
    route: 'offline',
    label: 'Offline',
    base: 'nav-offline-base',
    parts: [{ glyph: 'nav-offline-a', currentGlyph: 'nav-offline-a-on', motion: 'land', order: 0 }],
  },
  {
    route: 'playlists',
    label: 'Playlists',
    parts: [
      { glyph: 'nav-playlists-a', motion: 'draw', order: 0 },
      { glyph: 'nav-playlists-b', motion: 'draw', order: 1 },
      { glyph: 'nav-playlists-c', motion: 'draw', order: 2 },
      { glyph: 'nav-playlists-d', currentGlyph: 'nav-playlists-d-on', motion: 'drop', order: 2 },
    ],
  },
  {
    route: 'settings',
    label: 'Settings',
    parts: [
      { glyph: 'nav-settings-a', currentGlyph: 'nav-settings-a-on', motion: 'turn', order: 0 },
    ],
  },
];
