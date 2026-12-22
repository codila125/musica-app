import { type ReactElement, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Picture } from '@/shared/components/Picture';

import type { Track } from '@/shared/types/track';
import { pictureUrlFor } from '@/shared/utils/sized-artwork-url';

import { RecordDisc } from './RecordDisc';

type TrackArtworkProps = {
  /** Anything with optional cover art: a track, album or artist. */
  readonly track: Pick<Track, 'id' | 'artworkUrl'>;
  readonly size?: number;
  /** Corner radius; a share of the size unless given. */
  readonly radius?: number;
  /** Shown when there is no cover, instead of a record. */
  readonly fallback?: ReactElement;
  readonly testID?: string;
};

const CORNER_RATIO = 0.18;

/** Cover art, or a small record in the theme's material when there is none. */
export function TrackArtwork({
  track,
  size = 48,
  radius = Math.round(size * CORNER_RATIO),
  fallback = <RecordDisc size={size} />,
  testID,
}: TrackArtworkProps): ReactElement {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const { artworkUrl } = track;
  const hasCover = artworkUrl !== undefined && artworkUrl !== failedUrl;
  return (
    <View testID={testID} style={[styles.cover, { width: size, height: size }]}>
      {hasCover ? (
        <Picture
          source={pictureUrlFor(artworkUrl, size)}
          recyclingKey={artworkUrl}
          contentFit="cover"
          onError={() => setFailedUrl(artworkUrl)}
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        />
      ) : (
        fallback
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
