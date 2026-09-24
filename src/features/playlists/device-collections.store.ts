import { File, Paths } from 'expo-file-system';

const COLLECTIONS_FILE_NAME = 'device-music-collections.json';

type DeviceCollections = {
  readonly favorites: readonly string[];
};

function collectionsFile(): File {
  return new File(Paths.document, COLLECTIONS_FILE_NAME);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseIds(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0))];
}

function readCollections(): DeviceCollections {
  const file = collectionsFile();
  if (!file.exists) return { favorites: [] };

  try {
    const parsed: unknown = JSON.parse(file.textSync());
    if (!isRecord(parsed)) return { favorites: [] };
    return { favorites: parseIds(parsed.favorites) };
  } catch (error) {
    console.warn('Failed to read device music collections', error);
    return { favorites: [] };
  }
}

export function getLocalFavoriteIds(): readonly string[] {
  return readCollections().favorites;
}

export function setLocalFavoriteMembership(trackId: string, isIncluded: boolean): void {
  const file = collectionsFile();
  const collections = readCollections();
  const nextIds = isIncluded
    ? [...new Set([...collections.favorites, trackId])]
    : collections.favorites.filter((id) => id !== trackId);
  if (!file.exists) file.create({ intermediates: true });
  file.write(JSON.stringify({ favorites: nextIds }));
}
