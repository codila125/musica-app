import { Directory, File, Paths } from 'expo-file-system';

import type { Track } from '@/shared/types/track';
import { sizedArtworkUrl } from '@/shared/utils/sized-artwork-url';

import { trackStorageKey } from './track-storage-key';

const COVER_DIRECTORY_NAME = 'covers';
/** Sharp on a lock screen without a large download. */
const COVER_PIXELS = 480;
/** Older covers make room; a cover is small and quickly loaded again. */
const MAX_COVERS = 50;

function coverDirectory(): Directory {
  const directory = new Directory(Paths.cache, COVER_DIRECTORY_NAME);
  if (!directory.exists) directory.create();
  return directory;
}

function isOnServer(artworkUrl: string): boolean {
  return /^https?:/.test(artworkUrl);
}

function removeOldCovers(directory: Directory): void {
  const files = directory.list().filter((entry): entry is File => entry instanceof File);
  const oldest = files.sort((a, b) => (a.modificationTime ?? 0) - (b.modificationTime ?? 0));
  for (const file of oldest.slice(0, Math.max(0, files.length - MAX_COVERS))) file.delete();
}

/** The track's cover as a file on the phone, or null while it has none. */
export function savedCoverUri(track: Track): string | null {
  if (!track.artworkUrl) return null;
  if (!isOnServer(track.artworkUrl)) return track.artworkUrl;
  const file = new File(coverDirectory(), trackStorageKey(track));
  return file.exists ? file.uri : null;
}

/** Loads the cover from the server. Resolves to null when there is none or it does not load. */
export async function saveCover(track: Track): Promise<string | null> {
  if (!track.artworkUrl || !isOnServer(track.artworkUrl)) return null;
  try {
    const directory = coverDirectory();
    const name = trackStorageKey(track);
    const partial = new File(directory, `${name}.part`);
    await File.downloadFileAsync(sizedArtworkUrl(track.artworkUrl, COVER_PIXELS), partial, {
      idempotent: true,
    });
    const file = new File(directory, name);
    await partial.move(file, { overwrite: true });
    removeOldCovers(directory);
    return file.uri;
  } catch (error) {
    // The lock screen shows the song without its cover.
    console.warn('Failed to load the lock screen cover', error);
    return null;
  }
}
