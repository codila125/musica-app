import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Glyph } from '@/shared/components/Glyph';
import { RecordDisc } from '@/shared/components/RecordDisc';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { PressScale } from '@/shared/motion/PressScale';
import { PAGE_MARGIN } from '@/shared/theme';
import { formatSongCount } from '@/shared/utils/format-song-count';

type FavoritesCardProps = {
  /** Left out until it is known. */
  readonly songCount?: number;
  readonly isDisabled: boolean;
  readonly onPress: () => void;
};

/** The way into Favorites: a big card with a record running off its right edge. */
export function FavoritesCard({
  songCount,
  isDisabled,
  onPress,
}: FavoritesCardProps): ReactElement {
  return (
    <PressScale
      testID="playlist-collection-favorites"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={styles.margins}
    >
      <Surface material="surface" style={styles.card}>
        <View style={styles.record}>
          <RecordDisc size={278} />
        </View>
        <Glyph name="favorite-filled" size={30} />
        <View>
          <ThemedText type="title" style={styles.name}>
            Favorites
          </ThemedText>
          {songCount === undefined ? null : (
            <ThemedText type="small" themeColor="textSecondary" style={styles.count}>
              {formatSongCount(songCount)}
            </ThemedText>
          )}
        </View>
      </Surface>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  margins: {
    marginHorizontal: PAGE_MARGIN,
  },
  card: {
    height: 210,
    justifyContent: 'space-between',
    paddingHorizontal: PAGE_MARGIN,
    paddingVertical: 18,
    borderRadius: 26,
  },
  record: {
    position: 'absolute',
    top: -34,
    right: -74,
  },
  name: {
    fontSize: 29,
    lineHeight: 33,
  },
  count: {
    marginTop: 2,
    fontSize: 14,
    lineHeight: 19,
  },
});
