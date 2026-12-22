import type { ExpoConfig } from 'expo/config';

import packageJson from './package.json';
import { withNightIcon } from './scripts/brand/with-night-icon.ts';
import { withLeanApk } from './scripts/native/with-lean-apk.ts';
import { withSplashStatusBar } from './scripts/native/with-splash-status-bar.ts';
import { SPLASH_MARK_SIZE } from './src/features/launch/splash-mark.ts';
import { FONT_FAMILY } from './src/shared/font.ts';
import { resolvePalette } from './src/shared/palettes.ts';

// The icon and splash follow the phone's light or dark mode; the in-app theme picker can't change them.
const LIGHT = resolvePalette('system', 'light');
const DARK = resolvePalette('system', 'dark');

const FONT_DIRECTORY = './node_modules/@expo-google-fonts/instrument-sans';
const FONT_WEIGHTS = [
  { weight: 400, file: '400Regular/InstrumentSans_400Regular.ttf' },
  { weight: 500, file: '500Medium/InstrumentSans_500Medium.ttf' },
  { weight: 600, file: '600SemiBold/InstrumentSans_600SemiBold.ttf' },
  { weight: 700, file: '700Bold/InstrumentSans_700Bold.ttf' },
] as const;
const FONT_PATHS = FONT_WEIGHTS.map(({ file }) => `${FONT_DIRECTORY}/${file}`);

const EAS_PROJECT_ID = '33d08153-c33e-4b7f-b47b-ec8f03618c05';
// Reverse of the owned psbaral.com.np domain; permanent once published to a store.
const APP_IDENTIFIER = 'np.com.psbaral.musica';

function iconPath(name: string, file: string): string {
  return `./assets/images/icons/${name}/${file}.png`;
}

const config: ExpoConfig = {
  name: 'musica',
  slug: 'musica-app',
  // package.json is the single source of the app version.
  version: packageJson.version,
  // An update only reaches builds whose native layer hashes the same.
  runtimeVersion: { policy: 'fingerprint' },
  updates: {
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
  },
  // Phones only: iPads list their own orientations below, and Android 16 and
  // newer ignore this lock on screens at least 600dp wide.
  orientation: 'portrait',
  icon: iconPath(LIGHT.name, 'icon'),
  scheme: 'musicaapp',
  userInterfaceStyle: 'automatic',
  ios: {
    icon: { light: iconPath(LIGHT.name, 'icon'), dark: iconPath(DARK.name, 'icon') },
    supportsTablet: true,
    // Split View needs every orientation below, or the App Store rejects the build.
    requireFullScreen: false,
    infoPlist: {
      'UISupportedInterfaceOrientations~ipad': [
        'UIInterfaceOrientationPortrait',
        'UIInterfaceOrientationPortraitUpsideDown',
        'UIInterfaceOrientationLandscapeLeft',
        'UIInterfaceOrientationLandscapeRight',
      ],
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: true,
      },
      NSLocalNetworkUsageDescription:
        'Musica connects to Jellyfin and Subsonic servers on your local network.',
    },
    bundleIdentifier: APP_IDENTIFIER,
  },
  android: {
    adaptiveIcon: {
      foregroundImage: iconPath(LIGHT.name, 'android-icon-foreground'),
      backgroundImage: iconPath(LIGHT.name, 'android-icon-background'),
      monochromeImage: iconPath(LIGHT.name, 'android-icon-monochrome'),
    },
    predictiveBackGestureEnabled: false,
    package: APP_IDENTIFIER,
    // expo-media-library and expo-audio declare the storage and playback permissions.
    // Only songs are read, so the photo and video access the media plugin adds is stripped.
    blockedPermissions: ['android.permission.READ_MEDIA_VISUAL_USER_SELECTED'],
  },
  plugins: [
    'expo-router',
    'expo-asset',
    ['expo-media-library', { granularPermissions: ['audio'] }],
    [
      'expo-splash-screen',
      {
        backgroundColor: LIGHT.logo.tile,
        image: iconPath(LIGHT.name, 'splash-icon'),
        dark: {
          backgroundColor: DARK.logo.tile,
          image: iconPath(DARK.name, 'splash-icon'),
        },
        imageWidth: SPLASH_MARK_SIZE,
      },
    ],
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: FONT_FAMILY,
              fontDefinitions: FONT_WEIGHTS.map(({ weight, file }) => ({
                path: `${FONT_DIRECTORY}/${file}`,
                weight,
              })),
            },
          ],
        },
        ios: { fonts: FONT_PATHS },
      },
    ],
    'expo-secure-store',
    // Nothing is collected until the listener agrees to the first-launch prompt.
    ['expo-observe', { consent: 'not-granted' }],
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 29,
          buildArchs: ['arm64-v8a'],
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          usesCleartextTraffic: true,
          // The APK is downloaded directly, without a store to compress it.
          useLegacyPackaging: true,
          // For React Native's own image view; the app's pictures all go through expo-image.
          gifEnabled: false,
          webpEnabled: false,
        },
      },
    ],
    [
      'expo-audio',
      {
        enableBackgroundPlayback: true,
        recordAudioAndroid: false,
        microphonePermission: false,
      },
    ],
    'expo-image',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    router: {},
    eas: {
      projectId: EAS_PROJECT_ID,
    },
  },
};

const nativeConfig: ExpoConfig = withLeanApk(
  withSplashStatusBar(withNightIcon(config, `./assets/images/icons/${DARK.name}`)),
);

export default nativeConfig;
