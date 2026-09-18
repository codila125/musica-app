import { Image } from 'expo-image';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

type TrackArtworkProps = {
  readonly track: Track;
  readonly testID?: string;
};

export function TrackArtwork({ track, testID }: TrackArtworkProps): ReactElement {
  return (
    <Image
      testID={testID}
      source={track.artworkUrl ? { uri: track.artworkUrl } : undefined}
      style={styles.cover}
      contentFit="cover"
      transition={150}
    />
  );
}

const styles = StyleSheet.create({
  cover: {
    width: 44,
    height: 44,
    borderRadius: Spacing.two,
    backgroundColor: '#80808033',
  },
});
