import { memo, type NamedExoticComponent } from 'react';
import { StyleSheet } from 'react-native';

import type { BrowseRow } from '@/features/library/browse-rows';
import { HighlightedText } from '@/shared/components/HighlightedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { PressScale } from '@/shared/motion/PressScale';

export const ALBUM_COVER_RADIUS = 16;

type AlbumTileProps = {
  readonly album: BrowseRow;
  /** Width of the tile and of its square cover. */
  readonly size: number;
  readonly searchQuery?: string;
  readonly onPress: (album: BrowseRow) => void;
};

/** One album of a grid: its cover with the name and artist below. */
export const AlbumTile: NamedExoticComponent<AlbumTileProps> = memo(function AlbumTile({
  album,
  size,
  searchQuery,
  onPress,
}: AlbumTileProps) {
  return (
    <PressScale onPress={() => onPress(album)} style={{ width: size }}>
      <TrackArtwork track={album} size={size} radius={ALBUM_COVER_RADIUS} />
      <HighlightedText
        text={album.title}
        query={searchQuery}
        type="name"
        numberOfLines={1}
        style={styles.title}
      />
      {album.subtitle ? (
        <HighlightedText
          text={album.subtitle}
          query={searchQuery}
          type="small"
          themeColor="textSecondary"
          numberOfLines={1}
        />
      ) : null}
    </PressScale>
  );
});

const styles = StyleSheet.create({
  title: {
    marginTop: 8,
  },
});
