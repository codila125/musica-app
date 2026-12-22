import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ALBUM_COLUMN_GAP } from '@/features/library/album-tile-size';
import { Surface } from '@/shared/components/Surface';

import { ALBUM_COVER_RADIUS } from './AlbumTile';

const ROW_OPACITIES = [1, 0.7, 0.4] as const;

type LoadingAlbumsProps = {
  readonly columns: number;
  readonly tileSize: number;
};

/** The shape of an album grid that is still loading. */
export function LoadingAlbums({ columns, tileSize }: LoadingAlbumsProps): ReactElement {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={styles.grid}>
      {ROW_OPACITIES.map((opacity) => (
        <View key={opacity} style={[styles.row, { opacity }]}>
          {Array.from({ length: columns }, (_, column) => `column-${column}`).map((key) => (
            <View key={key}>
              <Surface
                material="raised"
                style={[styles.cover, { width: tileSize, height: tileSize }]}
              />
              <Surface material="raised" style={[styles.title, { width: tileSize * 0.7 }]} />
              <Surface material="surface" style={[styles.detail, { width: tileSize * 0.5 }]} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 18,
  },
  row: {
    flexDirection: 'row',
    gap: ALBUM_COLUMN_GAP,
  },
  cover: {
    borderRadius: ALBUM_COVER_RADIUS,
  },
  title: {
    height: 13,
    borderRadius: 7,
    marginTop: 12,
  },
  detail: {
    height: 10,
    borderRadius: 5,
    marginTop: 9,
    marginBottom: 2,
  },
});
