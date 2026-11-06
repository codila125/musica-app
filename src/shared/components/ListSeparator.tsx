import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { ThemedView } from './ThemedView';

/** The hairline drawn between rows of a list. */
export function ListSeparator(): ReactElement {
  return <ThemedView type="separator" style={styles.separator} />;
}

const styles = StyleSheet.create({
  separator: {
    height: StyleSheet.hairlineWidth,
  },
});
