import { Image, type ImageProps } from 'expo-image';
import type { ReactElement } from 'react';

/**
 * Every picture in the app. Keeps the decoded picture in memory: by default each
 * view holds its own copy, and a screen of rows and textures then outgrows the
 * graphics memory of a mid-range phone and drops to a few frames a second.
 */
export function Picture(props: ImageProps): ReactElement {
  return <Image cachePolicy="memory-disk" {...props} />;
}
