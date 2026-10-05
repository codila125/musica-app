import type { Track } from '@/shared/types/track';
import { readCachedLyrics } from './lyrics-cache';

const LRCLIB_ENDPOINT = 'https://lrclib.net/api/get';
const LRCLIB_SEARCH_ENDPOINT = 'https://lrclib.net/api/search';
const LRCLIB_CLIENT = 'Musica/1.0.0';
// Each source gets its own budget so a stalled server never eats into LRCLIB's wait.
const SERVER_TIMEOUT_MS = 10_000;
const LRCLIB_TIMEOUT_MS = 30_000;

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

function lyricLine(value: unknown): string | null {
  const text = nonEmptyText(value);
  if (text !== null) return text;
  if (typeof value !== 'object' || value === null) return null;

  const record = value as Record<string, unknown>;
  return nonEmptyText(record.Text) ?? nonEmptyText(record.text);
}

function lyricLines(value: readonly unknown[]): string | null {
  const lines = value.map(lyricLine).filter((line): line is string => line !== null);
  return lines.length > 0 ? lines.join('\n') : null;
}

export function parseLyricsResponse(payload: unknown): string | null {
  const text = nonEmptyText(payload);
  if (text !== null) return text;
  if (Array.isArray(payload)) return lyricLines(payload);
  if (typeof payload !== 'object' || payload === null) return null;

  const record = payload as Record<string, unknown>;
  const line = nonEmptyText(record.Text) ?? nonEmptyText(record.text);
  if (line !== null) return line;

  const subsonicResponse = record['subsonic-response'];
  if (subsonicResponse !== undefined) {
    const lyrics = parseLyricsResponse(subsonicResponse);
    if (lyrics !== null) return lyrics;
  }

  for (const key of [
    'plainLyrics',
    'syncedLyrics',
    'Lyrics',
    'lyrics',
    'value',
    'Value',
  ] as const) {
    const lyrics = parseLyricsResponse(record[key]);
    if (lyrics !== null) return lyrics;
  }

  return null;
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
    if (!response.ok) return null;

    const contentType = response.headers.get('content-type') ?? '';
    return contentType.includes('json') ? await response.json() : await response.text();
  } catch (error) {
    if (!signal?.aborted) console.warn(`Failed to fetch lyrics from ${uri}`, error);
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

async function fetchServerLyrics(uri: string, signal?: AbortSignal): Promise<string | null> {
  const payload = await fetchLyricsPayload(uri, { timeoutMs: SERVER_TIMEOUT_MS, signal });
  return payload === null ? null : parseLyricsResponse(payload);
}

export async function fetchLyrics(uri: string): Promise<string | null> {
  return fetchServerLyrics(uri);
}

function lrclibRequest(signal?: AbortSignal): PayloadRequest {
  return { timeoutMs: LRCLIB_TIMEOUT_MS, headers: { 'Lrclib-Client': LRCLIB_CLIENT }, signal };
}

function lrclibUri(track: Track): string {
  const parameters = new URLSearchParams({
    track_name: track.title.trim(),
    artist_name: track.artist?.trim() ?? '',
  });
  if (track.durationMs > 0) {
    parameters.set('duration', String(Math.round(track.durationMs / 1000)));
  }
  return `${LRCLIB_ENDPOINT}?${parameters.toString()}`;
}

async function fetchLrclibLyrics(track: Track, signal?: AbortSignal): Promise<string | null> {
  const payload = await fetchLyricsPayload(lrclibUri(track), lrclibRequest(signal));
  return hasMatchingArtist(payload, track) ? parseLyricsResponse(payload) : null;
}

function lrclibSearchUri(track: Track): string {
  const parameters = new URLSearchParams({ track_name: track.title.trim() });
  return `${LRCLIB_SEARCH_ENDPOINT}?${parameters.toString()}`;
}

function artistNames(value: string): readonly string[] {
  return value
    .split(/\s*(?:,|;|&|\b(?:feat\.?|ft\.?|featuring)\b)\s*/i)
    .map((artist) => artist.trim().toLowerCase())
    .filter((artist) => artist.length > 0);
}

function hasMatchingArtist(value: unknown, track: Track): boolean {
  if (typeof value !== 'object' || value === null) return false;

  const trackArtist = nonEmptyText(track.artist);
  const recordArtist = nonEmptyText((value as Record<string, unknown>).artistName);
  if (trackArtist === null || recordArtist === null) return false;

  const matchedArtists = artistNames(recordArtist);
  return artistNames(trackArtist).some((artist) => matchedArtists.includes(artist));
}

function isMatchingLrclibRecord(value: unknown, track: Track): boolean {
  if (typeof value !== 'object' || value === null) return false;

  const record = value as Record<string, unknown>;
  const title = nonEmptyText(record.trackName) ?? nonEmptyText(record.name);
  if (title?.toLowerCase() !== track.title.trim().toLowerCase()) return false;
  if (track.artist && !hasMatchingArtist(record, track)) return false;
  if (track.durationMs <= 0) return true;

  return (
    typeof record.duration === 'number' && Math.abs(record.duration - track.durationMs / 1000) <= 2
  );
}

function parseLrclibSearchResponse(payload: unknown, track: Track): string | null {
  if (!Array.isArray(payload)) return null;
  const match = payload.find((entry) => isMatchingLrclibRecord(entry, track));
  return parseLyricsResponse(match);
}

async function fetchLrclibSearchLyrics(track: Track, signal?: AbortSignal): Promise<string | null> {
  const payload = await fetchLyricsPayload(lrclibSearchUri(track), lrclibRequest(signal));
  return payload === null ? null : parseLrclibSearchResponse(payload, track);
}

async function loadLyricsForTrack(track: Track, signal: AbortSignal): Promise<string | null> {
  const localLyrics = nonEmptyText(track.lyrics);
  if (localLyrics !== null) return localLyrics;

  if (track.lyricsUri) {
    const serverLyrics = await fetchServerLyrics(track.lyricsUri, signal);
    if (serverLyrics !== null) return serverLyrics;
  }

  if (nonEmptyText(track.artist) !== null) {
    const lyrics = await fetchLrclibLyrics(track, signal);
    if (lyrics !== null) return lyrics;
  }
  if (nonEmptyText(track.title) === null) return null;
  return fetchLrclibSearchLyrics(track, signal);
}

export function fetchLyricsForTrack(
  track: Track,
  options: { readonly signal?: AbortSignal } = {},
): Promise<string | null> {
  const local = nonEmptyText(track.lyrics);
  if (local !== null) return Promise.resolve(local);
  const key = JSON.stringify([
    track.uri,
    track.title,
    track.artist,
    track.durationMs,
    track.lyricsUri,
  ]);
  return readCachedLyrics(key, (signal) => loadLyricsForTrack(track, signal), options.signal);
}
