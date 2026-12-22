import type { ReactElement } from 'react';
import { type DimensionValue, StyleSheet, View } from 'react-native';

import { PAGE_MARGIN } from '@/shared/theme';

import { Surface } from './Surface';

/** Uneven on purpose, like the titles they stand in for. */
const ROWS: readonly { readonly title: DimensionValue; readonly detail: DimensionValue }[] = [
  { title: '70%', detail: '34%' },
  { title: '52%', detail: '28%' },
  { title: '84%', detail: '40%' },
  { title: '40%', detail: '30%' },
  { title: '62%', detail: '24%' },
  { title: '48%', detail: '38%' },
  { title: '76%', detail: '30%' },
  { title: '58%', detail: '26%' },
  { title: '66%', detail: '34%' },
];
const FADE_PER_ROW = 0.09;

/** The shape of a list that is still loading. */
export function LoadingRows(): ReactElement {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading">
      {ROWS.map(({ title, detail }, index) => (
        <View key={String(title)} style={[styles.row, { opacity: 1 - index * FADE_PER_ROW }]}>
          <Surface material="raised" style={styles.cover} />
          <View style={styles.words}>
            <Surface material="raised" style={[styles.title, { width: title }]} />
            <Surface material="surface" style={[styles.detail, { width: detail }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: PAGE_MARGIN,
  },
  cover: {
    width: 48,
    height: 48,
    borderRadius: 9,
  },
  words: {
    flex: 1,
    gap: 9,
  },
  title: {
    height: 13,
    borderRadius: 7,
  },
  detail: {
    height: 10,
    borderRadius: 5,
  },
});
