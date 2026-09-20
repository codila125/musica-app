import { describe, expect, it } from 'bun:test';

import appConfig from '../../app.json';

describe('native app configuration', () => {
  it('declares the iOS local-network usage description', () => {
    // Given the app connects to user-provided local servers

    // When the iOS configuration is inspected

    // Then iOS can explain why local-network access is needed
    expect(appConfig.expo.ios?.infoPlist?.NSLocalNetworkUsageDescription).toBe(
      'Musica connects to Jellyfin and Subsonic servers on your local network.',
    );
  });

  it('enables Android cleartext traffic for supported HTTP servers', () => {
    // Given the app accepts explicit http server URLs

    // When the native build plugins are inspected
    const cleartextPlugin = appConfig.expo.plugins.find(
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
    const buildPropertiesPlugin = appConfig.expo.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties',
    );

    // Then the generated iOS app adopts the scene lifecycle
    expect(buildPropertiesPlugin).toEqual([
      'expo-build-properties',
      expect.objectContaining({ ios: { enableSceneSupport: true } }),
    ]);
  });
});
