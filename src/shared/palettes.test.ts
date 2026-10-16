import { describe, expect, it } from 'bun:test';
import { appearanceFor, PALETTES, parseThemePreference, resolvePalette } from './palettes';

describe('resolvePalette', () => {
  it('follows a light system appearance with Sunset', () => {
    // Given the user follows the system appearance

    // When the system is in light mode
    const palette = resolvePalette('system', 'light');

    // Then the light Sunset palette is used
    expect(palette).toBe(PALETTES.sunset);
  });

  it('follows a dark system appearance with Night', () => {
    // Given the user follows the system appearance

    // When the system is in dark mode
    const palette = resolvePalette('system', 'dark');

    // Then the dark Night palette is used
    expect(palette).toBe(PALETTES.night);
  });

  it('treats an unknown system appearance as light', () => {
    // Given the user follows the system appearance

    // When the system reports no appearance
    const palette = resolvePalette('system', null);

    // Then the light Sunset palette is used
    expect(palette).toBe(PALETTES.sunset);
  });

  it('keeps a chosen palette regardless of the system appearance', () => {
    // Given the user chose Dusk

    // When the system is in light mode
    const palette = resolvePalette('dusk', 'light');

    // Then Dusk is still used
    expect(palette).toBe(PALETTES.dusk);
  });
});

describe('parseThemePreference', () => {
  it('accepts a stored palette name', () => {
    // Given a stored palette name
    const stored = 'night';

    // When it is parsed
    const preference = parseThemePreference(stored);

    // Then it becomes that preference
    expect(preference).toBe('night');
  });

  it('falls back to the system appearance for unknown values', () => {
    // Given a corrupted stored value
    const stored = 'neon';

    // When it is parsed
    const preference = parseThemePreference(stored);

    // Then the system appearance is followed
    expect(preference).toBe('system');
  });
});

describe('appearanceFor', () => {
  it('lets the system decide when following the system appearance', () => {
    // Given the user follows the system appearance

    // When the native appearance is chosen
    const appearance = appearanceFor('system');

    // Then the system stays in charge
    expect(appearance).toBe('unspecified');
  });

  it('forces native controls to match a chosen dark palette', () => {
    // Given the user picked Dusk

    // When the native appearance is chosen
    const appearance = appearanceFor('dusk');

    // Then native controls render dark
    expect(appearance).toBe('dark');
  });
});

describe('logo tile', () => {
  it('matches the Sunset app background so the icon and splash blend into the app', () => {
    // Given the Sunset palette
    const { logo, colors } = PALETTES.sunset;

    // When its icon tile is compared with the app background

    // Then they are the same colour
    expect(logo.tile).toBe(colors.background);
  });

  it('matches the Dusk app background', () => {
    // Given the Dusk palette
    const { logo, colors } = PALETTES.dusk;

    // When its icon tile is compared with the app background

    // Then they are the same colour
    expect(logo.tile).toBe(colors.background);
  });

  it('matches the Night app background', () => {
    // Given the Night palette
    const { logo, colors } = PALETTES.night;

    // When its icon tile is compared with the app background

    // Then they are the same colour
    expect(logo.tile).toBe(colors.background);
  });
});
