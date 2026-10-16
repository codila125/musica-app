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
    readonly backdrop: string;
  };
};

// Shared by the app background and the icon tile, so the splash screen and
// home-screen icon blend straight into the app.
const SUNSET_BACKGROUND = '#F5EEE3';
const DUSK_BACKGROUND = '#1B1745';
const NIGHT_BACKGROUND = '#1A1A19';

export const PALETTES: Readonly<Record<PaletteName, Palette>> = {
  sunset: {
    name: 'sunset',
    label: 'Sunset',
    scheme: 'light',
    logo: { tile: SUNSET_BACKGROUND, sun: '#D85A30', horizon: '#993C1D' },
    colors: {
      text: '#4A1B0C',
      textSecondary: '#993C1D',
      background: SUNSET_BACKGROUND,
      backgroundElement: '#ECE2D3',
      backgroundSelected: '#E4D2BE',
      accent: '#D85A30',
      onAccent: SUNSET_BACKGROUND,
      separator: '#E2D3C0',
      danger: '#A32D2D',
      liked: '#D85A30',
      backdrop: 'rgba(74, 27, 12, 0.4)',
    },
  },
  dusk: {
    name: 'dusk',
    label: 'Dusk',
    scheme: 'dark',
    logo: { tile: DUSK_BACKGROUND, sun: '#F0997B', horizon: '#CECBF6' },
    colors: {
      text: '#EEEDFE',
      textSecondary: '#AFA9EC',
      background: DUSK_BACKGROUND,
      backgroundElement: '#26215C',
      backgroundSelected: '#3C3489',
      accent: '#CECBF6',
      onAccent: '#26215C',
      separator: '#3C3489',
      danger: '#F09595',
      liked: '#F0997B',
      backdrop: 'rgba(13, 11, 36, 0.6)',
    },
  },
  night: {
    name: 'night',
    label: 'Night',
    scheme: 'dark',
    logo: { tile: NIGHT_BACKGROUND, sun: '#FAC775', horizon: '#F1EFE8' },
    colors: {
      text: '#F1EFE8',
      textSecondary: '#B4B2A9',
      background: NIGHT_BACKGROUND,
      backgroundElement: '#2C2C2A',
      backgroundSelected: '#444441',
      accent: '#FAC775',
      onAccent: '#2C2C2A',
      separator: '#444441',
      danger: '#F09595',
      liked: '#FAC775',
      backdrop: 'rgba(0, 0, 0, 0.6)',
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
