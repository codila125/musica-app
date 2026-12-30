const LATEST_RELEASE_URL = 'https://api.github.com/repos/codila125/musica-app/releases/latest';
/** Fixed on purpose: a download address is never taken from a response. */
export const APK_DOWNLOAD_URL =
  'https://github.com/codila125/musica-app/releases/latest/download/musica.apk';

const REQUEST_TIMEOUT_MS = 10_000;
const VERSION_TAG = /^v(\d+\.\d+\.\d+)$/;

function versionFrom(release: unknown): string {
  const tag =
    typeof release === 'object' && release !== null && 'tag_name' in release
      ? release.tag_name
      : null;
  const version = typeof tag === 'string' ? VERSION_TAG.exec(tag)?.[1] : undefined;
  if (version === undefined) throw new Error('The latest release has no version');
  return version;
}

/** The phone app's newest release. Desktop releases are never marked latest. */
export async function fetchLatestVersion({
  timeoutMs = REQUEST_TIMEOUT_MS,
}: {
  readonly timeoutMs?: number;
} = {}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(LATEST_RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`GitHub answered with status ${response.status}`);
    return versionFrom(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}

export function isNewerVersion(candidate: string, installed: string): boolean {
  const installedParts = installed.split('.').map(Number);
  const differences = candidate
    .split('.')
    .map((part, index) => Number(part) - (installedParts[index] ?? 0));
  return (differences.find((difference) => difference !== 0) ?? 0) > 0;
}
