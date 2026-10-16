import { describe, expect, it } from 'bun:test';

import appConfig from '../../app.config';
import { FONT_FAMILY } from '../../src/shared/font';
import { PALETTES } from '../../src/shared/palettes';

describe('native app configuration', () => {
  it('shows the app as musica on the home screen', () => {
    // Given the Expo app configuration

    // When the display name is inspected

    // Then the app is called musica
    expect(appConfig.name).toBe('musica');
  });

  it('declares the iOS local-network usage description', () => {
    // Given the app connects to user-provided local servers

    // When the iOS configuration is inspected

    // Then iOS can explain why local-network access is needed
    expect(appConfig.ios?.infoPlist?.NSLocalNetworkUsageDescription).toBe(
      'Musica connects to Jellyfin and Subsonic servers on your local network.',
    );
  });

  it('enables Android cleartext traffic for supported HTTP servers', () => {
    // Given the app accepts explicit http server URLs

    // When the native build plugins are inspected
    const cleartextPlugin = appConfig.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties',
    );

    // Then Android receives the matching cleartext network setting
    expect(cleartextPlugin).toEqual([
      'expo-build-properties',
      expect.objectContaining({
        android: expect.objectContaining({ usesCleartextTraffic: true }),
      }),
    ]);
  });

  it('enables the scene lifecycle required by the iOS 27 SDK', () => {
    // Given the app is built with the iOS 27 SDK

    // When the native build plugins are inspected
    const buildPropertiesPlugin = appConfig.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties',
    );

    // Then the generated iOS app adopts the scene lifecycle
    expect(buildPropertiesPlugin).toEqual([
      'expo-build-properties',
      expect.objectContaining({ ios: { enableSceneSupport: true } }),
    ]);
  });

  it('installs the Sunset Horizon icon', () => {
    // Given Sunset is the installed app icon

    // When the icon configuration is inspected

    // Then iOS and Android both use the Sunset artwork and tile colour
    expect(appConfig.ios?.icon).toBe('./assets/images/icons/sunset/icon.png');
    expect(appConfig.android?.adaptiveIcon?.backgroundColor).toBe(PALETTES.sunset.logo.tile);
  });

  it('embeds the Musica font for Android under its family name', () => {
    // Given the app sets its text in the bundled font

    // When the font plugin is inspected
    const fontPlugin = appConfig.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-font',
    );

    // Then Android registers the weights under the same family name
    expect(fontPlugin).toEqual([
      'expo-font',
      expect.objectContaining({
        android: { fonts: [expect.objectContaining({ fontFamily: FONT_FAMILY })] },
      }),
    ]);
  });
});
