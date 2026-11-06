import { Image } from 'expo-image';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

type TrackArtworkProps = {
  /** Anything with optional cover art: a track, album or artist. */
  readonly track: Pick<Track, 'id' | 'artworkUrl'>;
  readonly testID?: string;
};

export function TrackArtwork({ track, testID }: TrackArtworkProps): ReactElement {
  const theme = useTheme();
  return (
    <Image
      testID={testID}
      source={track.artworkUrl}
      style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}
      contentFit="cover"
    />
  );
}

const styles = StyleSheet.create({
  cover: {
    width: 44,
    height: 44,
    borderRadius: Spacing.two,
  },
});
