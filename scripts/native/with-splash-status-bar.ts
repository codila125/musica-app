import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ExpoConfig } from 'expo/config';
import {
  AndroidConfig,
  type ConfigPlugin,
  withAndroidStyles,
  withDangerousMod,
} from 'expo/config-plugins';

export const SPLASH_THEME = 'Theme.App.SplashScreen';
const IS_LIGHT = 'is_splash_light';

type Styles = AndroidConfig.Resources.ResourceXML;

export function setSplashStatusBar(styles: Styles): Styles {
  return AndroidConfig.Styles.assignStylesValue(styles, {
    add: true,
    name: 'android:windowLightStatusBar',
    value: `@bool/${IS_LIGHT}`,
    parent: { name: SPLASH_THEME, parent: 'Theme.SplashScreen' },
  });
}

async function writeIsLight(folder: string, isLight: boolean): Promise<void> {
  await mkdir(folder, { recursive: true });
  await writeFile(
    join(folder, 'splash.xml'),
    `<resources>\n    <bool name="${IS_LIGHT}">${isLight}</bool>\n</resources>\n`,
  );
}

/** Expo can only fix one icon colour, but the splash is light or dark with the phone. */
export const withSplashStatusBar: ConfigPlugin = (config: ExpoConfig) =>
  withDangerousMod(
    withAndroidStyles(config, (modConfig) => {
      modConfig.modResults = setSplashStatusBar(modConfig.modResults);
      return modConfig;
    }),
    [
      'android',
      async (modConfig) => {
        const resources = join(modConfig.modRequest.platformProjectRoot, 'app/src/main/res');
        await writeIsLight(join(resources, 'values'), true);
        await writeIsLight(join(resources, 'values-night'), false);
        return modConfig;
      },
    ],
  );
