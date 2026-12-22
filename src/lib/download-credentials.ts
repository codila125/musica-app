import type { Track } from '@/shared/types/track';
import { readSecureValueSync, writeSecureValueSync } from './secure-store';

const CREDENTIALS_KEY = 'downloads.credentials';
/** The query parameters that carry a Jellyfin or Subsonic login. */
const CREDENTIAL_PARAMETER = /([?&])(ApiKey|t|s)=([^&#]*)/g;
const BLANK_CREDENTIAL_PARAMETER = /([?&])(ApiKey|t|s)=(?=[&#]|$)/g;
const SERVER_HOST = /^https?:\/\/[^/?#]+/;
const USERNAME_PARAMETER = /[?&]u=([^&#]*)/;

type AccountCredentials = Readonly<Record<string, string>>;
/** Credential parameters by server account, exactly as they appear in the account's URLs. */
type DownloadCredentials = Readonly<Record<string, AccountCredentials>>;

function accountKey(url: string): string | null {
  const host = SERVER_HOST.exec(url)?.[0];
  return host === undefined ? null : `${host}|${USERNAME_PARAMETER.exec(url)?.[1] ?? ''}`;
}

function mapUrls(track: Track, transform: (url: string) => string): Track {
  return {
    ...track,
    uri: transform(track.uri),
    ...(track.artworkUrl ? { artworkUrl: transform(track.artworkUrl) } : {}),
    ...(track.lyricsUri ? { lyricsUri: transform(track.lyricsUri) } : {}),
  };
}

function blankCredentials(url: string): string {
  return accountKey(url) === null ? url : url.replace(CREDENTIAL_PARAMETER, '$1$2=');
}

function fillCredentials(url: string, credentials: DownloadCredentials): string {
  const account = credentials[accountKey(url) ?? ''];
  if (account === undefined) return url;
  // Filled in place, so the URL matches the original and its cached cover is found offline.
  return url.replace(
    BLANK_CREDENTIAL_PARAMETER,
    (_match, separator: string, name: string) => `${separator}${name}=${account[name] ?? ''}`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAccountCredentials(value: unknown): value is AccountCredentials {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string');
}

function parseCredentials(stored: string | null): DownloadCredentials {
  if (stored === null) return {};
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!isRecord(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, AccountCredentials] =>
        isAccountCredentials(entry[1]),
      ),
    );
  } catch (error) {
    console.warn('Failed to read download credentials', error);
    return {};
  }
}

/** The credentials `tracks` need: their own where present, otherwise the ones already stored. */
function credentialsFor(
  tracks: readonly Track[],
  stored: DownloadCredentials,
): DownloadCredentials {
  const needed = new Map<string, AccountCredentials>();
  for (const { uri } of tracks) {
    const key = accountKey(uri);
    if (key === null) continue;
    const own = [...uri.matchAll(CREDENTIAL_PARAMETER)].flatMap(([, , name, value]) =>
      name && value ? [[name, value] as const] : [],
    );
    const account = { ...(needed.get(key) ?? stored[key]), ...Object.fromEntries(own) };
    if (Object.keys(account).length > 0) needed.set(key, account);
  }
  return Object.fromEntries(needed);
}

export function hasCredentials(track: Track): boolean {
  const blanked = withoutCredentials(track);
  return (
    blanked.uri !== track.uri ||
    blanked.artworkUrl !== track.artworkUrl ||
    blanked.lyricsUri !== track.lyricsUri
  );
}

/** `track` with its login blanked out, safe to keep in a plain file. */
export function withoutCredentials(track: Track): Track {
  return mapUrls(track, blankCredentials);
}

/** Puts the logins held in secure storage back into `tracks`. */
export function restoreCredentials(tracks: readonly Track[]): readonly Track[] {
  try {
    const credentials = parseCredentials(readSecureValueSync(CREDENTIALS_KEY));
    return tracks.map((track) => mapUrls(track, (url) => fillCredentials(url, credentials)));
  } catch (error) {
    // The audio is on the device, so downloads stay playable without covers or server lyrics.
    console.warn('Failed to read download credentials', error);
    return tracks;
  }
}

/** Keeps the logins `tracks` need in secure storage and drops those no download uses. */
export function saveCredentials(tracks: readonly Track[]): void {
  try {
    const stored = readSecureValueSync(CREDENTIALS_KEY);
    const next = JSON.stringify(credentialsFor(tracks, parseCredentials(stored)));
    if (next !== (stored ?? '{}')) writeSecureValueSync(CREDENTIALS_KEY, next);
  } catch (error) {
    console.warn('Failed to save download credentials', error);
  }
}
