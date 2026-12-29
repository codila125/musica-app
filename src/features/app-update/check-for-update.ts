import type { AppEnvironment } from '@/lib/app-environment';
import { downloadOverTheAirUpdate } from '@/lib/app-update';

import { fetchLatestVersion, isNewerVersion } from './latest-release';

export type UpdateOutcome =
  | { readonly status: 'ready' }
  | { readonly status: 'available'; readonly version: string }
  | { readonly status: 'upToDate' }
  | { readonly status: 'failed' };

type InstalledApp = Pick<AppEnvironment, 'platformName' | 'appVersion'>;

const FAILED: UpdateOutcome = { status: 'failed' };
const UP_TO_DATE: UpdateOutcome = { status: 'upToDate' };

async function checkOverTheAir(): Promise<UpdateOutcome> {
  try {
    const result = await downloadOverTheAirUpdate();
    return result === 'ready' ? { status: 'ready' } : UP_TO_DATE;
  } catch (error: unknown) {
    console.warn('Failed to check for an over-the-air update', error);
    return FAILED;
  }
}

/** Only Android installs from a file; iOS gets new builds from the App Store. */
async function checkForApk({ platformName, appVersion }: InstalledApp): Promise<UpdateOutcome> {
  if (platformName !== 'android') return UP_TO_DATE;
  try {
    if (appVersion === null) throw new Error('The installed version is unknown');
    const version = await fetchLatestVersion();
    return isNewerVersion(version, appVersion) ? { status: 'available', version } : UP_TO_DATE;
  } catch (error: unknown) {
    console.warn('Failed to check for a new APK', error);
    return FAILED;
  }
}

export async function checkForUpdate(app: InstalledApp): Promise<UpdateOutcome> {
  const overTheAir = await checkOverTheAir();
  if (overTheAir.status === 'ready') return overTheAir;

  const apk = await checkForApk(app);
  // A failed step must not read as "up to date" when nothing newer turned up.
  return apk.status === 'upToDate' ? overTheAir : apk;
}
