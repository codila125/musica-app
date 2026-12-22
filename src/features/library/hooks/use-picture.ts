import { useState } from 'react';

import { pictureUrlFor } from '@/shared/utils/sized-artwork-url';

type LoadedPicture = { readonly url: string | undefined; readonly onError: () => void };

/** A picture's address for the size it is shown at, or nothing once it has failed to load. */
export function usePicture(artworkUrl: string | undefined, size: number): LoadedPicture {
  const [failedUrl, setFailedUrl] = useState<string>();
  const isShown = artworkUrl !== undefined && artworkUrl !== failedUrl;
  return {
    url: isShown ? pictureUrlFor(artworkUrl, size) : undefined,
    onError: () => setFailedUrl(artworkUrl),
  };
}
