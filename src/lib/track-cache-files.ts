import { Directory, File, Paths } from 'expo-file-system';
import type { Track } from '@/shared/types/track';
import { trackStorageKey } from './track-storage-key';

const CACHE_DIRECTORY_NAME = 'tracks';
const DOWNLOAD_DIRECTORY_NAME = 'downloads';
const DOWNLOAD_MANIFEST_NAME = 'downloads.json';
const FALLBACK_EXTENSION = 'mp3';

export function cacheDirectory(): Directory {
  const directory = new Directory(Paths.cache, CACHE_DIRECTORY_NAME);
  if (!directory.exists) directory.create();
  return directory;
}

// Keep explicit downloads in app-private storage. They are never registered
// with expo-media-library, so other media apps cannot discover them.
export function downloadDirectory(): Directory {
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
export function fileNameFor(track: Track): string {
  const extension = track.format?.toLowerCase().replace(/[^a-z0-9]/g, '') || FALLBACK_EXTENSION;
  return `${trackStorageKey(track)}.${extension}`;
}

export function cacheFileFor(track: Track): File {
  return new File(cacheDirectory(), fileNameFor(track));
}

export function cachePartialFileFor(track: Track): File {
  return new File(cacheDirectory(), `${fileNameFor(track)}.part`);
}

export function downloadedFileFor(track: Track): File {
  return new File(downloadDirectory(), fileNameFor(track));
}

export function downloadedPartialFileFor(track: Track): File {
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

export function readDownloadedTracks(): readonly Track[] {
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

export function writeDownloadedManifest(tracks: readonly Track[]): void {
  const manifest = downloadManifest();
  if (!manifest.exists) manifest.create({ intermediates: true });
  manifest.write(JSON.stringify(tracks));
}
