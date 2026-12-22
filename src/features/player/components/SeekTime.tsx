import type { ReactElement } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { formatDuration } from '@/shared/utils/format-duration';

type SeekTimeProps = {
  readonly seconds: number;
  readonly align: 'left' | 'center' | 'right';
  readonly style?: TextStyle;
  readonly testID?: string;
};

/** A time in digits of equal width, in a fixed box so nothing beside it moves. */
export function SeekTime({ seconds, align, style, testID }: SeekTimeProps): ReactElement {
  return (
    <ThemedText
      testID={testID}
      type="small"
      themeColor="textSecondary"
      style={[styles.time, { textAlign: align }, style]}
    >
      {formatDuration(seconds * 1000)}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  time: {
    width: 44,
    fontWeight: 600,
    fontVariant: ['tabular-nums'],
  },
});
