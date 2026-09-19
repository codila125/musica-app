import { Directory, File, Paths } from 'expo-file-system';

import type { Track } from '@/shared/types/track';

const CACHE_DIRECTORY_NAME = 'tracks';
const FALLBACK_EXTENSION = 'mp3';
const inFlightDownloads = new Map<string, Promise<string | null>>();
const cacheListeners = new Set<() => void>();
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

/**
 * Track ids come from remote servers, so keep only filename-safe characters.
 * The extension matters: players resolve a local file's format from it, so a
 * cached track must keep the source's real extension to be playable.
 */
function fileNameFor(track: Track): string {
  const extension = track.format?.toLowerCase() ?? FALLBACK_EXTENSION;
  return `${track.id.replace(/[^a-zA-Z0-9]/g, '_')}.${extension}`;
}

function fileFor(track: Track): File {
  return new File(cacheDirectory(), fileNameFor(track));
}

function partialFileFor(track: Track): File {
  return new File(cacheDirectory(), `${fileNameFor(track)}.part`);
}

function notifyTrackCacheChanged(): void {
  for (const listener of cacheListeners) listener();
}

export function subscribeToTrackCache(listener: () => void): () => void {
  cacheListeners.add(listener);
  return () => cacheListeners.delete(listener);
}

/** Keeps the currently playing cached track safe from a user-initiated clear. */
export function markCachedTrackActive(track: Track | null): void {
  activeCachedFileName = track ? fileNameFor(track) : null;
  notifyTrackCacheChanged();
}

/** The on-disk URI for a track, or null when it has not been cached yet. */
export function cachedUri(track: Track): string | null {
  const file = fileFor(track);
  return file.exists ? file.uri : null;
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
  for (const key of inFlightDownloads.keys()) keepFileNames.add(`${key}.part`);

  for (const entry of cacheDirectory().list()) {
    if (entry instanceof File && !keepFileNames.has(entry.name)) entry.delete();
  }
  notifyTrackCacheChanged();
}

async function downloadTrack(track: Track): Promise<string | null> {
  const partial = partialFileFor(track);
  const destination = fileFor(track);

  try {
    // Android streams the body straight to the destination, so a failed
    // download leaves a truncated file behind. Download to a sibling and move
    // it into place only on success.
    const downloaded = await File.downloadFileAsync(track.uri, partial, { idempotent: true });
    await downloaded.move(destination, { overwrite: true });
    notifyTrackCacheChanged();
    return destination.uri;
  } catch (error) {
    // A failed prefetch is not fatal — playback falls back to streaming.
    if (partial.exists) partial.delete();
    console.warn(`Failed to cache track ${track.id}`, error);
    return null;
  }
}

/** Downloads a track into the cache. Resolves to its local URI, or null on failure. */
export async function cacheTrack(track: Track): Promise<string | null> {
  const existing = cachedUri(track);
  if (existing) return existing;

  const key = fileNameFor(track);
  const inFlight = inFlightDownloads.get(key);
  if (inFlight) return inFlight;

  const download = downloadTrack(track);
  inFlightDownloads.set(key, download);

  try {
    return await download;
  } finally {
    if (inFlightDownloads.get(key) === download) inFlightDownloads.delete(key);
  }
}

/** Drops every cached track outside `keepTracks`, keeping the cache bounded. */
export function pruneCache(keepTracks: readonly Track[]): void {
  // Keep in-flight downloads too, so pruning cannot delete a `.part` file out
  // from under a prefetch that is still running.
  const keepFileNames = new Set(
    keepTracks.flatMap((track) => [fileNameFor(track), `${fileNameFor(track)}.part`]),
  );
  if (activeCachedFileName) keepFileNames.add(activeCachedFileName);
  for (const key of inFlightDownloads.keys()) keepFileNames.add(`${key}.part`);

  let didDelete = false;
  for (const entry of cacheDirectory().list()) {
    if (entry instanceof File && !keepFileNames.has(entry.name)) {
      entry.delete();
      didDelete = true;
    }
  }
  if (didDelete) notifyTrackCacheChanged();
}
