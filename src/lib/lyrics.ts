import type { Track } from '@/shared/types/track';
import { formatLrcLine } from './lrc';
import { readCachedLyrics } from './lyrics-cache';
import { loadOnlineLyricsEnabled } from './online-lyrics-preference';

const LRCLIB_SEARCH_ENDPOINT = 'https://lrclib.net/api/search';
const LRCLIB_CLIENT = 'Musica/1.0.0';
// Each source gets its own budget so a stalled server never eats into LRCLIB's wait.
const SERVER_TIMEOUT_MS = 10_000;
const LRCLIB_TIMEOUT_MS = 30_000;
const DURATION_TOLERANCE_SECONDS = 2;
const NOT_FOUND_STATUS = 404;
const SUBSONIC_NOT_FOUND_CODE = 70;
// OpenSubsonic's timed lyrics, and the plain-text endpoint every Subsonic server has.
const LYRICS_BY_ID_PATH = '/rest/getLyricsBySongId.view?';
const LYRICS_BY_TITLE_PATH = '/rest/getLyrics.view?';
const ARTIST_SEPARATOR = /\s*(?:,|;|&|\b(?:feat\.?|ft\.?|featuring)\b)\s*/i;
// Jellyfin counts time in 100-nanosecond ticks.
const TICKS_PER_MILLISECOND = 10_000;

type ServerLine = { readonly startMs: number | null; readonly text: string };

type PayloadRequest = {
  readonly timeoutMs: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
};

function nonEmptyText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** Null when no line has words, so another source can be tried. */
function joinLines(lines: readonly ServerLine[]): string | null {
  if (lines.every(({ text }) => nonEmptyText(text) === null)) return null;
  return nonEmptyText(
    lines
      .map(({ startMs, text }) => (startMs === null ? text : formatLrcLine(startMs, text)))
      .map((line) => line.trimEnd())
      .join('\n'),
  );
}

/** Drops the query string, which carries the source's credentials. */
function withoutQuery(uri: string): string {
  return uri.split('?')[0] ?? uri;
}

function jellyfinLyrics(record: Record<string, unknown>): string | null {
  if (!Array.isArray(record.Lyrics)) return null;
  return joinLines(
    record.Lyrics.map((line: unknown) => {
      const { Text: words, Start: startTicks } = asRecord(line) ?? {};
      return {
        startMs: typeof startTicks === 'number' ? startTicks / TICKS_PER_MILLISECOND : null,
        text: typeof words === 'string' ? words : '',
      };
    }),
  );
}

function subsonicResponse(payload: unknown): Record<string, unknown> | null {
  return asRecord(asRecord(payload)?.['subsonic-response']);
}

function subsonicError(payload: unknown): string | null {
  const response = subsonicResponse(payload);
  if (response?.status !== 'failed') return null;
  const error = asRecord(response.error);
  if (error?.code === SUBSONIC_NOT_FOUND_CODE) return null;
  return nonEmptyText(error?.message) ?? 'unknown error';
}

/** OpenSubsonic lyrics, taking the first synced version when a song has several. */
function structuredLyrics(response: Record<string, unknown> | null): string | null {
  const versions = asRecord(response?.lyricsList)?.structuredLyrics;
  if (!Array.isArray(versions)) return null;
  const records = versions.map(asRecord).filter((record) => record !== null);
  const version = records.find((record) => record.synced === true) ?? records[0];
  if (!Array.isArray(version?.line)) return null;

  // A positive offset means the lyrics appear sooner.
  const offsetMs = typeof version.offset === 'number' ? version.offset : 0;
  return joinLines(
    version.line.map((line: unknown) => {
      const { value, start } = asRecord(line) ?? {};
      return {
        startMs: typeof start === 'number' ? Math.max(0, start - offsetMs) : null,
        text: typeof value === 'string' ? value : '',
      };
    }),
  );
}

/** Reads lyrics from a Jellyfin, Subsonic or plain-text server response. */
export function parseLyricsResponse(payload: unknown): string | null {
  const record = asRecord(payload);
  if (record === null) return nonEmptyText(payload);
  const response = subsonicResponse(record);
  return (
    jellyfinLyrics(record) ??
    structuredLyrics(response) ??
    nonEmptyText(asRecord(response?.lyrics)?.value)
  );
}

/** Lyrics the track already carries, such as tags or a previous download. */
export function embeddedLyrics(track: Track): string | null {
  return nonEmptyText(track.lyrics);
}

async function fetchLyricsPayload(
  uri: string,
  { timeoutMs, headers, signal }: PayloadRequest,
): Promise<unknown | null> {
  if (signal?.aborted) return null;
  const controller = new AbortController();
  const abort = (): void => controller.abort();
  const timeout = setTimeout(abort, timeoutMs);
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(uri, { headers, signal: controller.signal });
    if (!response.ok) {
      if (response.status !== NOT_FOUND_STATUS) {
        console.warn(
          `Lyrics request to ${withoutQuery(uri)} failed with status ${response.status}`,
        );
      }
      return null;
    }

    const contentType = response.headers.get('content-type') ?? '';
    return contentType.includes('json') ? await response.json() : await response.text();
  } catch (error) {
    // Timeouts and caller cancellations are expected misses, not failures.
    if (!controller.signal.aborted) {
      console.warn(`Failed to fetch lyrics from ${withoutQuery(uri)}`, error);
    }
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

async function fetchServerLyrics(uri: string, request: PayloadRequest): Promise<string | null> {
  const deadline = Date.now() + request.timeoutMs;
  const payload = await fetchLyricsPayload(uri, request);
  if (uri.includes(LYRICS_BY_ID_PATH) && !subsonicResponse(payload)?.lyricsList) {
    // An older server without timed lyrics; both requests share one wait.
    const timeoutMs = deadline - Date.now();
    if (timeoutMs <= 0) return null;
    const plainUri = uri.replace(LYRICS_BY_ID_PATH, LYRICS_BY_TITLE_PATH);
    return fetchServerLyrics(plainUri, { ...request, timeoutMs });
  }

  const error = subsonicError(payload);
  if (error === null) return parseLyricsResponse(payload);

  console.warn(`Lyrics request to ${withoutQuery(uri)} failed: ${error}`);
  return null;
}

function splitArtists(value: string): readonly string[] {
  return value
    .split(ARTIST_SEPARATOR)
    .map((artist) => artist.trim())
    .filter((artist) => artist.length > 0);
}

function sharesArtist(trackArtist: string, recordArtist: string): boolean {
  const recordArtists = splitArtists(recordArtist).map((artist) => artist.toLowerCase());
  return splitArtists(trackArtist).some((artist) => recordArtists.includes(artist.toLowerCase()));
}

function lrclibSearchUri(track: Track): string {
  const parameters = new URLSearchParams({ track_name: track.title.trim() });
  // Searching by the lead artist alone still finds songs LRCLIB credits to fewer artists.
  const [leadArtist] = splitArtists(track.artist ?? '');
  if (leadArtist !== undefined) parameters.set('artist_name', leadArtist);
  return `${LRCLIB_SEARCH_ENDPOINT}?${parameters.toString()}`;
}

function isMatchingLrclibRecord(record: Record<string, unknown>, track: Track): boolean {
  const title = nonEmptyText(record.trackName);
  if (title?.toLowerCase() !== track.title.trim().toLowerCase()) return false;

  const trackArtist = nonEmptyText(track.artist);
  if (trackArtist !== null) {
    const recordArtist = nonEmptyText(record.artistName);
    if (recordArtist === null || !sharesArtist(trackArtist, recordArtist)) return false;
  }
  if (track.durationMs <= 0) return true;

  return (
    typeof record.duration === 'number' &&
    Math.abs(record.duration - track.durationMs / 1000) <= DURATION_TOLERANCE_SECONDS
  );
}

/** Lyrics that can follow the song, from any match, before the first plain ones. */
function lrclibLyrics(records: readonly Record<string, unknown>[]): string | null {
  const texts = [
    ...records.map((record) => nonEmptyText(record.syncedLyrics)),
    ...records.map((record) => nonEmptyText(record.plainLyrics)),
  ];
  return texts.find((text) => text !== null) ?? null;
}

async function fetchLrclibLyrics(track: Track, signal: AbortSignal): Promise<string | null> {
  const payload = await fetchLyricsPayload(lrclibSearchUri(track), {
    timeoutMs: LRCLIB_TIMEOUT_MS,
    // LRCLIB rejects OkHttp's default user agent (HTTP 520), so Android must name the app.
    headers: { 'Lrclib-Client': LRCLIB_CLIENT, 'User-Agent': LRCLIB_CLIENT },
    signal,
  });
  if (!Array.isArray(payload)) return null;

  return lrclibLyrics(
    payload
      .map(asRecord)
      .filter((record) => record !== null)
      .filter((record) => isMatchingLrclibRecord(record, track)),
  );
}

async function loadLyricsForTrack(track: Track, signal: AbortSignal): Promise<string | null> {
  if (track.lyricsUri) {
    const serverLyrics = await fetchServerLyrics(track.lyricsUri, {
      timeoutMs: SERVER_TIMEOUT_MS,
      signal,
    });
    if (serverLyrics !== null) return serverLyrics;
  }
  if (nonEmptyText(track.title) === null) return null;
  if (!(await loadOnlineLyricsEnabled())) return null;
  return fetchLrclibLyrics(track, signal);
}

export function fetchLyricsForTrack(
  track: Track,
  options: { readonly signal?: AbortSignal } = {},
): Promise<string | null> {
  const lyrics = embeddedLyrics(track);
  if (lyrics !== null) return Promise.resolve(lyrics);
  const key = JSON.stringify([
    track.uri,
    track.title,
    track.artist,
    track.durationMs,
    track.lyricsUri,
  ]);
  return readCachedLyrics(key, (signal) => loadLyricsForTrack(track, signal), options.signal);
}
