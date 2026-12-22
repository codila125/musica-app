import { type ReactElement, useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet } from 'react-native';

import { usePlayerProgress } from '@/features/player/hooks/use-player';
import { activeLineIndex } from '@/features/player/synced-lyrics.service';
import type { LyricLine } from '@/lib/lrc';
import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';
import { ScrollPanel } from './ScrollPanel';

export function SyncedLyrics({ lines }: { readonly lines: readonly LyricLine[] }): ReactElement {
  const { currentTime } = usePlayerProgress();
  const activeIndex = activeLineIndex(lines, currentTime);
  const lineCentersRef = useRef(new Map<number, number>());
  const [activeCenter, setActiveCenter] = useState<number | null>(null);

  useEffect(() => {
    setActiveCenter(lineCentersRef.current.get(activeIndex) ?? null);
  }, [activeIndex]);

  function handleLineLayout(index: number, event: LayoutChangeEvent): void {
    const { y, height } = event.nativeEvent.layout;
    const center = y + height / 2;
    lineCentersRef.current.set(index, center);
    if (index === activeIndex) setActiveCenter(center);
  }

  return (
    <ScrollPanel followedOffset={activeCenter}>
      {lines.map((line, index) => (
        <ThemedText
          // biome-ignore lint/suspicious/noArrayIndexKey: lines never move, and two can share a timing and text
          key={index}
          type="smallBold"
          themeColor={index === activeIndex ? 'text' : 'textSecondary'}
          aria-selected={index === activeIndex}
          onLayout={(event) => handleLineLayout(index, event)}
          style={styles.line}
        >
          {line.text}
        </ThemedText>
      ))}
    </ScrollPanel>
  );
}

const styles = StyleSheet.create({
  line: {
    textAlign: 'center',
    paddingVertical: Spacing.one,
  },
});
