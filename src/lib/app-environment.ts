import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

export type AppEnvironment = {
  readonly appVersion: string | null;
  readonly updateId: string | null;
  readonly channel: string | null;
  readonly platformName: string;
  readonly platformVersion: string;
};

export function readAppEnvironment(): AppEnvironment {
  return {
    appVersion: Constants.expoConfig?.version ?? null,
    updateId: Updates.isEmbeddedLaunch ? null : Updates.updateId,
    channel: Updates.channel,
    platformName: Platform.OS,
    platformVersion: String(Platform.Version),
  };
}
