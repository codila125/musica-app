import { Directory, File, Paths } from 'expo-file-system';
import type { Track } from '@/shared/types/track';
import { fetchLyricsForTrack } from './lyrics';

const CACHE_DIRECTORY_NAME = 'tracks';
const DOWNLOAD_DIRECTORY_NAME = 'downloads';
const DOWNLOAD_MANIFEST_NAME = 'downloads.json';
const FALLBACK_EXTENSION = 'mp3';
const inFlightCacheDownloads = new Map<string, Promise<string | null>>();
const inFlightSavedDownloads = new Map<string, Promise<string | null>>();
const cacheListeners = new Set<() => void>();
const downloadedTrackListeners = new Set<() => void>();
let activeCachedFileName: string | null = null;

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
  const directory = new Directory(Paths.cache, DOWNLOAD_DIRECTORY_NAME);
  if (!directory.exists) directory.create();
  return directory;
}

function downloadManifest(): File {
  return new File(Paths.cache, DOWNLOAD_MANIFEST_NAME);
}

/**
 * Track ids come from remote servers, so keep only filename-safe characters.
 * The extension matters: players resolve a local file's format from it, so a
 * cached track must keep the source's real extension to be playable.
 */
function fileNameFor(track: Track): string {
  const extension = track.format?.toLowerCase() ?? FALLBACK_EXTENSION;
  return `${track.id.replace(/[^a-zA-Z0-9]/g, '_')}.${extension}`;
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
    (record.downloadedAt === undefined || typeof record.downloadedAt === 'number')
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
}

function rememberDownloadedTrack(track: Track): boolean {
  const tracks = readDownloadedTracks();
  const downloadedAt = track.downloadedAt ?? Date.now();
  const savedTrack = { ...track, downloadedAt };
  const existingIndex = tracks.findIndex((savedTrack) => savedTrack.id === track.id);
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
  if (track.lyrics?.trim()) return track;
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
  downloadedTrackListeners.add(listener);
  return () => downloadedTrackListeners.delete(listener);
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
  return file.exists ? file.uri : null;
}

/** The private on-disk URI for a user-downloaded track, or null when absent. */
export function downloadedUri(track: Track): string | null {
  const file = downloadedFileFor(track);
  return file.exists ? file.uri : null;
}

/** Returns downloaded tracks whose private media files still exist. */
export function getDownloadedTracks(): readonly Track[] {
  return readDownloadedTracks();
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

  for (const entry of cacheDirectory().list()) {
    if (entry instanceof File && !keepFileNames.has(entry.name)) entry.delete();
  }
  notifyTrackCacheChanged();
}

async function downloadFile(
  track: Track,
  partial: File,
  destination: File,
): Promise<string | null> {
  try {
    if (track.uri.startsWith('file://') || track.uri.startsWith('content://')) {
      await new File(track.uri).copy(destination, { overwrite: true });
      return destination.uri;
    }

    // Android streams the body straight to the destination, so a failed
    // download leaves a truncated file behind. Download to a sibling and move
    // it into place only on success.
    const downloaded = await File.downloadFileAsync(track.uri, partial, { idempotent: true });
    await downloaded.move(destination, { overwrite: true });
    return destination.uri;
  } catch (error) {
    // A failed prefetch is not fatal — playback falls back to streaming.
    if (partial.exists) partial.delete();
    console.warn(`Failed to download track ${track.id}`, error);
    return null;
  }
}

/** Downloads a track into the cache. Resolves to its local URI, or null on failure. */
export function cacheTrack(track: Track): Promise<string | null> {
  const existing = cachedUri(track);
  if (existing) return Promise.resolve(existing);

  const key = fileNameFor(track);
  return startSharedDownload(inFlightCacheDownloads, key, async () => {
    const uri = await downloadFile(track, cachePartialFileFor(track), cacheFileFor(track));
    if (uri !== null) notifyTrackCacheChanged();
    return uri;
  });
}

/** Downloads a track into private offline storage. */
export function downloadTrack(track: Track): Promise<string | null> {
  const existing = downloadedUri(track);
  if (existing) {
    const savedTrack = getDownloadedTracks().find(
      (downloadedTrack) => downloadedTrack.id === track.id,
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
    const uri = await downloadFile(
      { ...track, uri: cachedUri(track) ?? track.uri },
      downloadedPartialFileFor(track),
      downloadedFileFor(track),
    );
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
  const tracks = readDownloadedTracks();
  if (wasDownloaded) file.delete();

  const remaining = tracks.filter((savedTrack) => savedTrack.id !== track.id);
  if (remaining.length !== tracks.length) writeDownloadedTracks(remaining);
  if (wasDownloaded || remaining.length !== tracks.length) notifyDownloadedTracksChanged();
}

/** Drops every cached track outside `keepTracks`, keeping the cache bounded. */
export function pruneCache(keepTracks: readonly Track[]): void {
  // Keep in-flight downloads too, so pruning cannot delete a `.part` file out
  // from under a prefetch that is still running.
  const keepFileNames = new Set(
    keepTracks.flatMap((track) => [fileNameFor(track), `${fileNameFor(track)}.part`]),
  );
  if (activeCachedFileName) keepFileNames.add(activeCachedFileName);
  for (const key of inFlightCacheDownloads.keys()) keepFileNames.add(`${key}.part`);

  let didDelete = false;
  for (const entry of cacheDirectory().list()) {
    if (entry instanceof File && !keepFileNames.has(entry.name)) {
      entry.delete();
      didDelete = true;
    }
  }
  if (didDelete) notifyTrackCacheChanged();
}
