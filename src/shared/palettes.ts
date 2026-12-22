/**
 * The single source of every colour in Musica. Each palette grows out of one
 * Horizon logo variant: `logo` is the icon artwork, `colors` the app UI.
 * Kept free of React Native imports so app.config.ts and the icon generator
 * can read it too.
 */

export const PALETTE_NAMES = ['sunset', 'dusk', 'night'] as const;

export type PaletteName = (typeof PALETTE_NAMES)[number];

export type ThemePreference = 'system' | PaletteName;

export type ColorScheme = 'light' | 'dark';

export type Palette = {
  readonly name: PaletteName;
  readonly label: string;
  readonly scheme: ColorScheme;
  readonly logo: {
    readonly tile: string;
    readonly sun: string;
    readonly horizon: string;
  };
  readonly colors: {
    readonly text: string;
    readonly textSecondary: string;
    readonly background: string;
    readonly backgroundElement: string;
    readonly backgroundSelected: string;
    readonly accent: string;
    readonly onAccent: string;
    readonly separator: string;
    readonly danger: string;
    readonly liked: string;
    /** Selected words and icons on the page; the accent itself is too light or dark to read. */
    readonly selected: string;
    /** The part of a progress line that is still to come. */
    readonly track: string;
    readonly onRecord: string;
    readonly onRecordSelected: string;
    /** Glow behind words that sit straight on the record. */
    readonly halo: string;
    readonly onSun: string;
    readonly shadow: string;
    readonly backdrop: string;
  };
};

// Shared by the app background and the icon tile, so the splash screen and
// home-screen icon blend straight into the app.
const SUNSET_BACKGROUND = '#F5EEE3';
const DUSK_BACKGROUND = '#1B1745';
const NIGHT_BACKGROUND = '#171716';

export const PALETTES: Readonly<Record<PaletteName, Palette>> = {
  sunset: {
    name: 'sunset',
    label: 'Sunset',
    scheme: 'light',
    logo: {
      tile: SUNSET_BACKGROUND,
      sun: '#D85A30',
      horizon: '#993C1D',
    },
    colors: {
      text: '#4A1B0C',
      textSecondary: '#7C4635',
      background: SUNSET_BACKGROUND,
      backgroundElement: '#EADFCF',
      backgroundSelected: '#DECBB4',
      accent: '#BD4720',
      onAccent: '#FFF6E8',
      separator: '#DECDB8',
      danger: '#A32D2D',
      liked: '#D85A30',
      selected: '#A8401D',
      track: '#DBC6AD',
      onRecord: '#2E0F05',
      onRecordSelected: '#2E0F05',
      halo: '#F0BE82',
      onSun: '#2E0F05',
      shadow: 'rgba(0, 0, 0, 0.35)',
      backdrop: 'rgba(0, 0, 0, 0.55)',
    },
  },
  dusk: {
    name: 'dusk',
    label: 'Dusk',
    scheme: 'dark',
    logo: {
      tile: DUSK_BACKGROUND,
      sun: '#F0997B',
      horizon: '#CECBF6',
    },
    colors: {
      text: '#EEEDFE',
      textSecondary: '#B9B4F0',
      background: DUSK_BACKGROUND,
      backgroundElement: '#29235F',
      backgroundSelected: '#3C3489',
      accent: '#F0997B',
      onAccent: '#2A0F0A',
      separator: '#3A3380',
      danger: '#F6A3A3',
      liked: '#F0997B',
      selected: '#F7B49C',
      track: '#4B429B',
      onRecord: '#EEEDFE',
      onRecordSelected: '#FFD2C0',
      halo: '#251D66',
      onSun: '#2A0F0A',
      shadow: 'rgba(0, 0, 0, 0.35)',
      backdrop: 'rgba(0, 0, 0, 0.55)',
    },
  },
  night: {
    name: 'night',
    label: 'Night',
    scheme: 'dark',
    logo: {
      tile: NIGHT_BACKGROUND,
      sun: '#FAC775',
      horizon: '#F1EFE8',
    },
    colors: {
      text: '#F1EFE8',
      textSecondary: '#B4B2A9',
      background: NIGHT_BACKGROUND,
      backgroundElement: '#272725',
      backgroundSelected: '#3A3A37',
      accent: '#FAC775',
      onAccent: '#2B1D05',
      separator: '#363633',
      danger: '#F09595',
      liked: '#FAC775',
      selected: '#FAC775',
      track: '#4A4A45',
      onRecord: '#F1EFE8',
      onRecordSelected: '#FAC775',
      halo: '#06231A',
      onSun: '#2B1D05',
      shadow: 'rgba(0, 0, 0, 0.35)',
      backdrop: 'rgba(0, 0, 0, 0.55)',
    },
  },
};

const SYSTEM_PALETTES: Readonly<Record<ColorScheme, Palette>> = {
  light: PALETTES.sunset,
  dark: PALETTES.night,
};

export function resolvePalette(
  preference: ThemePreference,
  systemScheme: string | null | undefined,
): Palette {
  if (preference !== 'system') return PALETTES[preference];
  return systemScheme === 'dark' ? SYSTEM_PALETTES.dark : SYSTEM_PALETTES.light;
}

function isPaletteName(value: string): value is PaletteName {
  return (PALETTE_NAMES as readonly string[]).includes(value);
}

export function parseThemePreference(stored: string | null): ThemePreference {
  return stored !== null && isPaletteName(stored) ? stored : 'system';
}

/** Native controls (SwiftUI, Compose) follow this, so it must match the palette. */
export function appearanceFor(preference: ThemePreference): ColorScheme | 'unspecified' {
  return preference === 'system' ? 'unspecified' : PALETTES[preference].scheme;
}
