import { Directory, File, Paths } from 'expo-file-system';
import { AppState } from 'react-native';
import type { Track } from '@/shared/types/track';
import { fetchLyricsForTrack } from './lyrics';
import { trackStorageKey } from './track-storage-key';
import { scheduleTrackTransfer } from './track-transfers';

const CACHE_DIRECTORY_NAME = 'tracks';
const DOWNLOAD_DIRECTORY_NAME = 'downloads';
const DOWNLOAD_MANIFEST_NAME = 'downloads.json';
const FALLBACK_EXTENSION = 'mp3';
const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const cacheAccessTimes = new Map<string, number>();
const inFlightCacheDownloads = new Map<string, Promise<string | null>>();
const adoptedCacheDownloads = new Set<string>();
const inFlightSavedDownloads = new Map<string, Promise<string | null>>();
const cacheListeners = new Set<() => void>();
const downloadedTrackListeners = new Set<() => void>();
let activeCachedFileName: string | null = null;
let downloadedTracksSnapshot: readonly Track[] | null = null;
let downloadAppStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;

export type TrackCacheStats = {
  readonly trackCount: number;
  readonly sizeBytes: number;
};

function cacheDirectory(): Directory {
  const directory = new Directory(Paths.cache, CACHE_DIRECTORY_NAME);
  if (!directory.exists) directory.create();
  return directory;
}

// Keep explicit downloads in app-private storage. They are never registered
// with expo-media-library, so other media apps cannot discover them.
function downloadDirectory(): Directory {
  const directory = new Directory(Paths.document, DOWNLOAD_DIRECTORY_NAME);
  if (!directory.exists) directory.create();
  return directory;
}

function downloadManifest(): File {
  return new File(Paths.document, DOWNLOAD_MANIFEST_NAME);
}

/**
 * The extension matters: players resolve a local file's format from it, so a
 * cached track must keep the source's real extension to be playable.
 */
function fileNameFor(track: Track): string {
  const extension = track.format?.toLowerCase().replace(/[^a-z0-9]/g, '') || FALLBACK_EXTENSION;
  return `${trackStorageKey(track)}.${extension}`;
}

function cacheFileFor(track: Track): File {
  return new File(cacheDirectory(), fileNameFor(track));
}

function cachePartialFileFor(track: Track): File {
  return new File(cacheDirectory(), `${fileNameFor(track)}.part`);
}

function downloadedFileFor(track: Track): File {
  return new File(downloadDirectory(), fileNameFor(track));
}

function downloadedPartialFileFor(track: Track): File {
  return new File(downloadDirectory(), `${fileNameFor(track)}.part`);
}

function isTrack(value: unknown): value is Track {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.uri === 'string' &&
    typeof record.title === 'string' &&
    typeof record.durationMs === 'number' &&
    (record.artworkUrl === undefined || typeof record.artworkUrl === 'string') &&
    (record.lyrics === undefined || typeof record.lyrics === 'string') &&
    (record.lyricsUri === undefined || typeof record.lyricsUri === 'string') &&
    (record.format === undefined || typeof record.format === 'string') &&
    (record.downloadedAt === undefined || typeof record.downloadedAt === 'number') &&
    (record.gainDb === undefined || typeof record.gainDb === 'number')
  );
}

function readDownloadedTracks(): readonly Track[] {
  const manifest = downloadManifest();
  if (!manifest.exists) return [];

  try {
    const parsed: unknown = JSON.parse(manifest.textSync());
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isTrack).filter((track) => downloadedFileFor(track).exists);
  } catch (error) {
    console.warn('Failed to read offline downloads', error);
    return [];
  }
}

function writeDownloadedTracks(tracks: readonly Track[]): void {
  const manifest = downloadManifest();
  if (!manifest.exists) manifest.create({ intermediates: true });
  manifest.write(JSON.stringify(tracks));
  downloadedTracksSnapshot = tracks;
}

function rememberDownloadedTrack(track: Track): boolean {
  const tracks = getDownloadedTracks();
  const downloadedAt = track.downloadedAt ?? Date.now();
  const savedTrack = { ...track, downloadedAt };
  const existingIndex = tracks.findIndex(
    (savedTrack) => trackStorageKey(savedTrack) === trackStorageKey(track),
  );
  if (existingIndex === -1) {
    writeDownloadedTracks([...tracks, savedTrack]);
    return true;
  }
  const existingTrack = tracks[existingIndex];
  if (
    existingTrack?.downloadedAt !== undefined &&
    existingTrack.lyrics === savedTrack.lyrics &&
    existingTrack.lyricsUri === savedTrack.lyricsUri
  ) {
    return false;
  }
  writeDownloadedTracks([
    ...tracks.slice(0, existingIndex),
    savedTrack,
    ...tracks.slice(existingIndex + 1),
  ]);
  return true;
}

async function trackWithLyrics(track: Track): Promise<Track> {
  const lyrics = await fetchLyricsForTrack(track);
  return lyrics ? { ...track, lyrics } : track;
}

function startSharedDownload(
  downloads: Map<string, Promise<string | null>>,
  key: string,
  start: () => Promise<string | null>,
): Promise<string | null> {
  const existing = downloads.get(key);
  if (existing) return existing;

  const download = start();
  downloads.set(key, download);
  void download.then(
    () => {
      if (downloads.get(key) === download) downloads.delete(key);
    },
    () => {
      if (downloads.get(key) === download) downloads.delete(key);
    },
  );
  return download;
}

function notifyTrackCacheChanged(): void {
  for (const listener of cacheListeners) listener();
}

function notifyDownloadedTracksChanged(): void {
  for (const listener of downloadedTrackListeners) listener();
}

export function subscribeToTrackCache(listener: () => void): () => void {
  cacheListeners.add(listener);
  return () => cacheListeners.delete(listener);
}

export function subscribeToDownloadedTracks(listener: () => void): () => void {
  if (downloadedTrackListeners.size === 0) {
    downloadAppStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshDownloadedTracks();
    });
  }
  downloadedTrackListeners.add(listener);
  return () => {
    downloadedTrackListeners.delete(listener);
    if (downloadedTrackListeners.size === 0) {
      downloadAppStateSubscription?.remove();
      downloadAppStateSubscription = null;
    }
  };
}

/** Keeps the currently playing cached track safe from a user-initiated clear. */
export function markCachedTrackActive(track: Track | null): void {
  activeCachedFileName = track ? fileNameFor(track) : null;
}

/** The on-disk URI for a track, or null when it has not been cached yet. */
export function cachedUri(track: Track): string | null {
  const downloaded = downloadedUri(track);
  if (downloaded) return downloaded;
  const file = cacheFileFor(track);
  if (!file.exists) return null;
  cacheAccessTimes.set(file.name, Date.now());
  return file.uri;
}

/** The private on-disk URI for a user-downloaded track, or null when absent. */
export function downloadedUri(track: Track): string | null {
  const file = downloadedFileFor(track);
  return file.exists ? file.uri : null;
}

/** Shares a snapshot verified on first read and when the app returns to the foreground. */
export function getDownloadedTracks(): readonly Track[] {
  downloadedTracksSnapshot ??= readDownloadedTracks();
  return downloadedTracksSnapshot;
}

/** Rechecks disk state after returning from the background. */
export function refreshDownloadedTracks(): void {
  downloadedTracksSnapshot = null;
  notifyDownloadedTracksChanged();
}

export function getTrackCacheStats(): TrackCacheStats {
  let trackCount = 0;
  let sizeBytes = 0;

  for (const entry of cacheDirectory().list()) {
    if (!(entry instanceof File) || entry.name.endsWith('.part')) continue;
    trackCount += 1;
    sizeBytes += entry.size ?? 0;
  }

  return { trackCount, sizeBytes };
}

export function clearTrackCache(): void {
  const keepFileNames = new Set<string>();
  if (activeCachedFileName) keepFileNames.add(activeCachedFileName);
  for (const key of inFlightCacheDownloads.keys()) keepFileNames.add(`${key}.part`);
  for (const key of adoptedCacheDownloads) keepFileNames.add(key);

  for (const entry of cacheDirectory().list()) {
    if (entry instanceof File && !keepFileNames.has(entry.name)) {
      entry.delete();
      cacheAccessTimes.delete(entry.name);
    }
  }
  notifyTrackCacheChanged();
}

async function downloadFile(
  track: Track,
  {
    partial,
    destination,
    signal,
  }: {
    readonly partial: File;
    readonly destination: File;
    readonly signal?: AbortSignal;
  },
): Promise<string | null> {
  if (signal?.aborted) return null;
  try {
    if (track.uri.startsWith('file://') || track.uri.startsWith('content://')) {
      await new File(track.uri).copy(partial, { overwrite: true });
    } else {
      // Android can leave a truncated file on failure; publish the sibling only after success.
      await scheduleTrackTransfer(
        async () => {
          await File.downloadFileAsync(track.uri, partial, { idempotent: true, signal });
          return partial.uri;
        },
        { signal, isOfflineSave: destination.uri.startsWith(downloadDirectory().uri) },
      );
    }
    if (signal?.aborted) {
      if (partial.exists) partial.delete();
      return null;
    }
    await partial.move(destination, { overwrite: true });
    return destination.uri;
  } catch (error) {
    // A failed prefetch is not fatal — playback falls back to streaming.
    if (partial.exists) partial.delete();
    if (signal?.aborted) return null;
    console.warn(`Failed to download track ${track.id}`, error);
    return null;
  }
}

/** Downloads a track into the cache. Resolves to its local URI, or null on failure. */
export function cacheTrack(
  track: Track,
  options: { readonly signal?: AbortSignal } = {},
): Promise<string | null> {
  const existing = cachedUri(track);
  if (existing) return Promise.resolve(existing);

  const key = fileNameFor(track);
  const saved = inFlightSavedDownloads.get(key);
  if (saved) return saved;
  return startSharedDownload(inFlightCacheDownloads, key, async () => {
    const controller = new AbortController();
    const cancel = (): void => {
      if (!adoptedCacheDownloads.has(key)) controller.abort();
    };
    if (options.signal?.aborted) cancel();
    options.signal?.addEventListener('abort', cancel, { once: true });
    const uri = await downloadFile(track, {
      partial: cachePartialFileFor(track),
      destination: cacheFileFor(track),
      signal: controller.signal,
    });
    options.signal?.removeEventListener('abort', cancel);
    if (uri !== null) notifyTrackCacheChanged();
    return uri;
  });
}

/** Downloads a track into private offline storage. */
export function downloadTrack(track: Track): Promise<string | null> {
  const existing = downloadedUri(track);
  if (existing) {
    const savedTrack = getDownloadedTracks().find(
      (downloadedTrack) => trackStorageKey(downloadedTrack) === trackStorageKey(track),
    );
    if (savedTrack?.lyrics) return Promise.resolve(existing);
    return startSharedDownload(inFlightSavedDownloads, fileNameFor(track), async () => {
      if (rememberDownloadedTrack(await trackWithLyrics(track))) {
        notifyDownloadedTracksChanged();
      }
      return existing;
    });
  }

  const key = fileNameFor(track);
  return startSharedDownload(inFlightSavedDownloads, key, async () => {
    const pendingCache = inFlightCacheDownloads.get(key);
    adoptedCacheDownloads.add(key);
    const prefetchedUri = pendingCache ? await pendingCache : null;
    const uri = await downloadFile(
      { ...track, uri: prefetchedUri ?? cachedUri(track) ?? track.uri },
      { partial: downloadedPartialFileFor(track), destination: downloadedFileFor(track) },
    );
    adoptedCacheDownloads.delete(key);
    if (uri !== null) {
      if (rememberDownloadedTrack(await trackWithLyrics(track))) {
        notifyDownloadedTracksChanged();
      }
    }
    return uri;
  });
}

/** Removes a track from private offline storage. */
export function removeDownloadedTrack(track: Track): void {
  const file = downloadedFileFor(track);
  const wasDownloaded = file.exists;
  const tracks = getDownloadedTracks();
  if (wasDownloaded) file.delete();

  const remaining = tracks.filter(
    (savedTrack) => trackStorageKey(savedTrack) !== trackStorageKey(track),
  );
  if (remaining.length !== tracks.length) writeDownloadedTracks(remaining);
  if (wasDownloaded || remaining.length !== tracks.length) notifyDownloadedTracksChanged();
}

/** Retains recent audio up to the byte budget, protecting active files and transfers. */
export function pruneCache(keepTracks: readonly Track[]): void {
  const now = Date.now();
  for (const track of keepTracks) cacheAccessTimes.set(fileNameFor(track), now);
  const protectedNames = new Set<string>();
  if (activeCachedFileName) protectedNames.add(activeCachedFileName);
  for (const key of inFlightCacheDownloads.keys()) protectedNames.add(`${key}.part`);
  for (const key of adoptedCacheDownloads) protectedNames.add(key);
  const files = cacheDirectory()
    .list()
    .filter((entry): entry is File => entry instanceof File);
  const presentNames = new Set(files.map((file) => file.name));
  for (const name of cacheAccessTimes.keys()) {
    if (!presentNames.has(name)) cacheAccessTimes.delete(name);
  }
  const complete = files.filter((file) => !file.name.endsWith('.part'));
  let totalBytes = complete.reduce((total, file) => total + (file.size ?? 0), 0);
  complete.sort(
    (left, right) =>
      (cacheAccessTimes.get(left.name) ?? left.modificationTime ?? 0) -
      (cacheAccessTimes.get(right.name) ?? right.modificationTime ?? 0),
  );
  let didDelete = false;
  for (const file of files.filter((file) => file.name.endsWith('.part'))) {
    if (protectedNames.has(file.name)) continue;
    file.delete();
    didDelete = true;
  }
  for (const file of complete) {
    if (totalBytes <= MAX_CACHE_BYTES) break;
    if (protectedNames.has(file.name)) continue;
    totalBytes -= file.size ?? 0;
    file.delete();
    cacheAccessTimes.delete(file.name);
    didDelete = true;
  }
  if (didDelete) notifyTrackCacheChanged();
}
