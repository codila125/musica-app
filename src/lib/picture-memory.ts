import { Image } from 'expo-image';

/** Frees the decoded pictures no view is showing, such as every texture of the theme just left. */
export function releasePictures(): void {
  Image.clearMemoryCache().catch((error: unknown) =>
    console.warn('Failed to release pictures', error),
  );
}
