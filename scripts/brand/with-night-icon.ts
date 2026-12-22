import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ExpoConfig } from 'expo/config';
import { type ConfigPlugin, withDangerousMod } from 'expo/config-plugins';

const LAYERS = ['background', 'foreground'] as const;
const ICON = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_night_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_night_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`;

/** Adds the icon in `iconDirectory` to Android's resources, for dark mode only. */
export async function writeNightIcon(iconDirectory: string, resources: string): Promise<void> {
  const pictures = join(resources, 'mipmap-xxxhdpi');
  const icons = join(resources, 'mipmap-night-anydpi-v26');
  await Promise.all([pictures, icons].map((folder) => mkdir(folder, { recursive: true })));
  await Promise.all([
    ...LAYERS.map((layer) =>
      copyFile(
        join(iconDirectory, `android-icon-${layer}.png`),
        join(pictures, `ic_launcher_night_${layer}.png`),
      ),
    ),
    ...['ic_launcher', 'ic_launcher_round'].map((name) =>
      writeFile(join(icons, `${name}.xml`), ICON),
    ),
  ]);
}

/** Expo has a dark icon setting for iOS only, so this does the same for Android. */
export const withNightIcon: ConfigPlugin<string> = (config: ExpoConfig, iconDirectory) =>
  withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const { projectRoot, platformProjectRoot } = modConfig.modRequest;
      await writeNightIcon(
        join(projectRoot, iconDirectory),
        join(platformProjectRoot, 'app/src/main/res'),
      );
      return modConfig;
    },
  ]);
