import type { ReactNode } from 'react';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';

const MIN_LYRICS_PANEL_HEIGHT = 72;
const MAX_LYRICS_PANEL_HEIGHT = 280;

export function lyricsPanelHeight(contentHeight: number): number {
  if (!Number.isFinite(contentHeight) || contentHeight <= 0) {
    return MIN_LYRICS_PANEL_HEIGHT;
  }
  return Math.min(contentHeight, MAX_LYRICS_PANEL_HEIGHT);
}

type LyricsPanelProps = {
  readonly lyrics?: string | null;
  readonly isLoading?: boolean;
  readonly children?: ReactNode;
};

export function LyricsPanel({ lyrics, isLoading = false, children }: LyricsPanelProps) {
  const [contentHeight, setContentHeight] = useState(0);
  const text = isLoading ? 'Loading lyrics…' : lyrics?.trim() || 'No lyrics found';

  return (
    <View testID="lyrics-panel" style={styles.panel}>
      <ScrollView
        testID="lyrics-scroll"
        nestedScrollEnabled
        showsVerticalScrollIndicator
        style={{ height: lyricsPanelHeight(contentHeight) }}
        contentContainerStyle={styles.content}
        onContentSizeChange={(_width, height) => setContentHeight(height)}
      >
        {children ?? (
          <ThemedText type="small" style={styles.text}>
            {text}
          </ThemedText>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignSelf: 'stretch',
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  text: {
    textAlign: 'center',
  },
});
