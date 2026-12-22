import { memo, type NamedExoticComponent } from 'react';
import { StyleSheet, View } from 'react-native';

import type { BrowseRow } from '@/features/library/browse-rows';
import { Glyph } from '@/shared/components/Glyph';
import { HighlightedText } from '@/shared/components/HighlightedText';
import { PressScale } from '@/shared/motion/PressScale';
import { PAGE_MARGIN } from '@/shared/theme';

import { ArtistPortrait } from './ArtistPortrait';

const PORTRAIT_SIZE = 52;

type ArtistRowProps = {
  readonly artist: BrowseRow;
  readonly searchQuery?: string;
  readonly onPress: (artist: BrowseRow) => void;
};

export const ArtistRow: NamedExoticComponent<ArtistRowProps> = memo(function ArtistRow({
  artist,
  searchQuery,
  onPress,
}: ArtistRowProps) {
  return (
    <PressScale
      accessibilityLabel={artist.title}
      onPress={() => onPress(artist)}
      style={styles.row}
    >
      <ArtistPortrait artist={artist} size={PORTRAIT_SIZE} />
      <HighlightedText
        text={artist.title}
        query={searchQuery}
        type="name"
        numberOfLines={1}
        style={styles.name}
      />
      <View style={styles.arrow}>
        <Glyph name="chevron-right" size={23} color="textSecondary" />
      </View>
    </PressScale>
  );
});

const styles = StyleSheet.create({
  row: {
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingLeft: PAGE_MARGIN,
    paddingRight: 6,
  },
  name: {
    flex: 1,
  },
  /** As wide as the three-dot buttons of the song list, so both share one column. */
  arrow: {
    width: 40,
    alignItems: 'center',
  },
});
