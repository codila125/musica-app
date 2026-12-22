import { memo, type NamedExoticComponent } from 'react';
import { StyleSheet, View } from 'react-native';

import type { BrowseRow } from '@/features/library/browse-rows';
import { Glyph } from '@/shared/components/Glyph';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { PressScale } from '@/shared/motion/PressScale';
import { PAGE_MARGIN } from '@/shared/theme';

type AlbumRowProps = {
  readonly row: BrowseRow;
  readonly onPress: (row: BrowseRow) => void;
};

/** An album among an artist's songs, as tall as a song's row. Its arrow is in line with the dots. */
export const AlbumRow: NamedExoticComponent<AlbumRowProps> = memo(function AlbumRow({
  row,
  onPress,
}: AlbumRowProps) {
  return (
    <PressScale onPress={() => onPress(row)} style={styles.row}>
      <TrackArtwork track={row} size={48} radius={9} />
      <View style={styles.words}>
        <ThemedText type="name" numberOfLines={1}>
          {row.title}
        </ThemedText>
        {row.subtitle ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {row.subtitle}
          </ThemedText>
        ) : null}
      </View>
      <View style={styles.arrow}>
        <Glyph name="chevron-right" size={24} color="textSecondary" />
      </View>
    </PressScale>
  );
});

const styles = StyleSheet.create({
  row: {
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingLeft: PAGE_MARGIN,
    paddingRight: 4,
  },
  words: {
    flex: 1,
  },
  arrow: {
    width: 44,
    alignItems: 'center',
  },
});
