import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { GrainedText } from '@/shared/components/GrainedText';
import { ListMessage } from '@/shared/components/ListMessage';
import { ThemedText } from '@/shared/components/ThemedText';

type PanelMessageProps = {
  readonly title: string;
  readonly message: string;
  readonly isBeside: boolean;
};

/** Said where the lyrics or queue would be: centred on phones, left-aligned beside the cover. */
export function PanelMessage({ title, message, isBeside }: PanelMessageProps): ReactElement {
  if (!isBeside) return <ListMessage title={title} message={message} />;
  return (
    <View style={styles.beside}>
      <GrainedText type="message" accessibilityRole="header">
        {title}
      </GrainedText>
      <ThemedText type="lead" themeColor="textSecondary">
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  beside: {
    flex: 1,
    justifyContent: 'center',
    gap: 12,
  },
});
