import { describe, expect, it } from 'bun:test';
import expoPackageJson from 'expo/package.json';
import appConfig from '../../app.config';
import easConfig from '../../eas.json';
import packageJson from '../../package.json';
import { SPLASH_MARK_SIZE } from '../../src/features/launch/splash-mark';
import { FONT_FAMILY } from '../../src/shared/font';
import { resolvePalette } from '../../src/shared/palettes';

describe('native app configuration', () => {
  it('shows the app as musica on the home screen', () => {
    // Given the Expo app configuration

    // When the display name is inspected

    // Then the app is called musica
    expect(appConfig.name).toBe('musica');
  });

  it('identifies the app under the owned psbaral.com.np domain on both platforms', () => {
    // Given the Expo app configuration

    // When the store identifiers are inspected

    // Then iOS and Android share the reverse-domain identifier
    expect(appConfig.ios?.bundleIdentifier).toBe('np.com.psbaral.musica');
    expect(appConfig.android?.package).toBe('np.com.psbaral.musica');
  });

  it('keeps the photo and video access permission out of the Android manifest', () => {
    // Given the app only reads songs, while expo-media-library always declares photo access

    // When the Android blocked permissions are inspected

    // Then the selected photos and videos permission is stripped from the build
    expect(appConfig.android?.blockedPermissions).toContain(
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
    );
  });

  it('builds production as an installable APK for direct download', () => {
    // Given the EAS build configuration

    // When the production Android build type is inspected

    // Then it produces an APK users can sideload
    expect(easConfig.build.production.android.buildType).toBe('apk');
  });

  it('builds only from committed code so every APK maps to a commit', () => {
    // Given the EAS CLI configuration

    // When the commit requirement is inspected

    // Then a dirty working tree cannot be built
    expect(easConfig.cli.requireCommit).toBe(true);
  });

  it('marks preview builds as internal test builds', () => {
    // Given the EAS build configuration

    // When the preview distribution is inspected

    // Then preview APKs are internal, not release candidates
    expect(easConfig.build.preview.distribution).toBe('internal');
  });

  it('builds each profile with its own EAS environment variables', () => {
    // Given the EAS build configuration

    // When the profile environments are inspected

    // Then preview and production read their matching EAS environment
    expect(easConfig.build.preview.environment).toBe('preview');
    expect(easConfig.build.production.environment).toBe('production');
  });

  it('takes the app version from package.json', () => {
    // Given the version recorded in package.json

    // When the Expo app version is inspected

    // Then both report the same version
    expect(appConfig.version).toBe(packageJson.version);
  });

  it('lets EAS number each build while package.json owns the app version', () => {
    // Given the EAS build configuration

    // When its versioning settings are inspected

    // Then EAS keeps build numbers remotely and bumps them on every preview build
    expect(easConfig.cli?.appVersionSource).toBe('remote');
    expect(easConfig.build.preview.autoIncrement).toBe(true);
  });

  it('ties over-the-air updates to the native fingerprint', () => {
    // Given the Expo app configuration

    // When the runtime version is inspected

    // Then an update only reaches builds whose native layer matches
    expect(appConfig.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  it('fetches over-the-air updates from the EAS project', () => {
    // Given the EAS project the app is linked to
    const projectId = appConfig.extra?.eas?.projectId;

    // When the update source is inspected

    // Then the app checks that project's EAS Update endpoint
    expect(appConfig.updates?.url).toBe(`https://u.expo.dev/${projectId}`);
  });

  it('subscribes each build profile to its own update channel', () => {
    // Given the EAS build configuration

    // When the channel of each profile is inspected

    // Then preview and production builds receive updates separately
    expect(easConfig.build.preview.channel).toBe('preview');
    expect(easConfig.build.production.channel).toBe('production');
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

  it('keeps the APK small, as listeners download it directly', () => {
    // Given no store compresses the download

    // When the native build plugins are inspected
    const buildPlugin = appConfig.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties',
    );

    // Then libraries are compressed, and the image formats of React Native's unused image view are left out
    expect(buildPlugin).toEqual([
      'expo-build-properties',
      expect.objectContaining({
        android: expect.objectContaining({
          useLegacyPackaging: true,
          gifEnabled: false,
          webpEnabled: false,
        }),
      }),
    ]);
  });

  it('starts EAS Observe without consent so nothing is sent before the listener agrees', () => {
    // Given usage data is only shared after the first-launch prompt

    // When the native build plugins are inspected
    const observePlugin = appConfig.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-observe',
    );

    // Then native collection is off from the very first launch
    expect(observePlugin).toEqual(['expo-observe', { consent: 'not-granted' }]);
  });

  it('gets the scene lifecycle required by the iOS 27 SDK from Expo SDK 58 or newer', () => {
    // Given the installed Expo SDK

    // When its version is inspected

    // Then it is new enough to ship the UIKit scene lifecycle itself
    expect(Bun.semver.satisfies(expoPackageJson.version, '>=58.0.0')).toBe(true);
  });

  it('installs the textured Sunset icon, and the Night one for dark mode', () => {
    // Given the phone's light and dark modes show Sunset and Night

    // When the icon configuration is inspected
    const { ios, android } = appConfig;

    // Then both platforms use the materials of each
    expect(ios?.icon).toEqual({
      light: './assets/images/icons/sunset/icon.png',
      dark: './assets/images/icons/night/icon.png',
    });
    expect(android?.adaptiveIcon).toMatchObject({
      foregroundImage: './assets/images/icons/sunset/android-icon-foreground.png',
      backgroundImage: './assets/images/icons/sunset/android-icon-background.png',
    });
    expect(appConfig).toHaveProperty('mods.android.dangerous');
  });

  it('runs full size on iPads in every orientation while iPhones stay portrait', () => {
    // Given the app has layouts for wide screens

    // When the iOS configuration is inspected
    const { orientation, ios } = appConfig;

    // Then only iPads may rotate, and may share the screen with another app
    expect(orientation).toBe('portrait');
    expect(ios?.supportsTablet).toBe(true);
    expect(ios?.requireFullScreen).toBe(false);
    expect(ios?.infoPlist?.['UISupportedInterfaceOrientations~ipad']).toEqual([
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationPortraitUpsideDown',
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight',
    ]);
  });

  it('shows the mark on the splash at the size the launch animation starts from', () => {
    // Given the launch animation begins with the splash picture still in place

    // When the splash plugin is inspected
    const splashPlugin = appConfig.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
    );

    // Then its size and both backgrounds are the ones the animation uses
    expect(splashPlugin).toEqual([
      'expo-splash-screen',
      expect.objectContaining({
        imageWidth: SPLASH_MARK_SIZE,
        backgroundColor: resolvePalette('system', 'light').logo.tile,
        dark: expect.objectContaining({
          backgroundColor: resolvePalette('system', 'dark').logo.tile,
        }),
      }),
    ]);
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
