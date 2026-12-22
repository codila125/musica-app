import type { ExpoConfig } from 'expo/config';
import { type ConfigPlugin, withAppBuildGradle } from 'expo/config-plugins';

const PACKAGING = `
android {
    // Listeners download the APK itself, so its code is worth compressing.
    packaging.dex.useLegacyPackaging = true
    // Libraries bring their texts in 88 languages; the app speaks one.
    androidResources.localeFilters.add('en')
}
`;

export function addLeanPackaging(buildFile: string): string {
  return buildFile.includes(PACKAGING) ? buildFile : buildFile + PACKAGING;
}

/** Shrinks the APK in ways that Expo has no setting for. */
export const withLeanApk: ConfigPlugin = (config: ExpoConfig) =>
  withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = addLeanPackaging(modConfig.modResults.contents);
    return modConfig;
  });
