import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { GrainedText } from './GrainedText';
import { ThemedText } from './ThemedText';

type ListMessageProps = {
  readonly title: string;
  readonly message: string;
};

/** Said in place of a list's rows when there are none, such as no search results. */
export function ListMessage({ title, message }: ListMessageProps): ReactElement {
  return (
    <View style={styles.area}>
      <GrainedText
        type="message"
        accessibilityRole="header"
        textBreakStrategy="balanced"
        style={styles.centred}
      >
        {title}
      </GrainedText>
      <ThemedText
        type="lead"
        themeColor="textSecondary"
        textBreakStrategy="balanced"
        style={[styles.message, styles.centred]}
      >
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  centred: {
    textAlign: 'center',
  },
  message: {
    marginTop: 12,
    maxWidth: 330,
  },
});
