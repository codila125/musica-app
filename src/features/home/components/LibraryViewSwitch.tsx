import type { ReactElement } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { LIBRARY_VIEW_LABEL, type LibraryView } from '@/features/library/library-view';
import { GrainedText } from '@/shared/components/GrainedText';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { PressScale } from '@/shared/motion/PressScale';
import { PAGE_MARGIN } from '@/shared/theme';

const SMALL_PHONE_WIDTH = 400;
/** The words are large already; more than this pushes the last one off a phone. */
const LARGEST_WORD_SCALE = 1.1;

type LibraryViewSwitchProps = {
  readonly views: readonly LibraryView[];
  readonly selection: LibraryView;
  readonly onSelect: (view: LibraryView) => void;
};

/** Home's title: large words that are also the way to songs, albums and artists. */
export function LibraryViewWords({
  views,
  selection,
  onSelect,
}: LibraryViewSwitchProps): ReactElement {
  const { width } = useWindowDimensions();
  const isPhone = useWindowLayout().windowClass === 'phone';
  const size = isPhone ? (width < SMALL_PHONE_WIDTH ? 'small' : 'regular') : 'wide';
  const selectedWord = (
    <GrainedText
      type="title"
      maxFontSizeMultiplier={LARGEST_WORD_SCALE}
      accessibilityRole={views.length > 0 ? undefined : 'header'}
      style={wordStyles[size]}
    >
      {LIBRARY_VIEW_LABEL[selection]}
    </GrainedText>
  );
  if (views.length === 0) return selectedWord;
  return (
    <View accessibilityRole="tablist" style={[styles.words, { gap: WORD_GAPS[size] }]}>
      {views.map((view) => {
        const isSelected = view === selection;
        return (
          <PressScale
            key={view}
            accessibilityRole="tab"
            accessibilityLabel={LIBRARY_VIEW_LABEL[view]}
            aria-selected={isSelected}
            hitSlop={6}
            onPress={() => onSelect(view)}
          >
            {isSelected ? (
              selectedWord
            ) : (
              <ThemedText
                type="title"
                themeColor="textSecondary"
                maxFontSizeMultiplier={LARGEST_WORD_SCALE}
                style={[wordStyles[size], styles.quietWord]}
              >
                {LIBRARY_VIEW_LABEL[view]}
              </ThemedText>
            )}
          </PressScale>
        );
      })}
    </View>
  );
}

/** What a search looks through, below the search bar. */
export function LibraryViewChips({
  views,
  selection,
  onSelect,
}: LibraryViewSwitchProps): ReactElement {
  return (
    <View accessibilityRole="tablist" style={styles.chips}>
      {views.map((view) => {
        const isSelected = view === selection;
        return (
          <PressScale
            key={view}
            accessibilityRole="tab"
            accessibilityLabel={LIBRARY_VIEW_LABEL[view]}
            aria-selected={isSelected}
            hitSlop={4}
            onPress={() => onSelect(view)}
          >
            <Surface material={isSelected ? 'primary' : 'raised'} style={styles.chip}>
              <ThemedText type="smallBold" themeColor={isSelected ? 'onAccent' : 'text'}>
                {LIBRARY_VIEW_LABEL[view]}
              </ThemedText>
            </Surface>
          </PressScale>
        );
      })}
    </View>
  );
}

const WORD_GAPS = { small: 14, regular: 18, wide: 22 } as const;

const wordStyles = StyleSheet.create({
  small: {
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.78,
  },
  regular: {
    fontSize: 29,
    lineHeight: 35,
    letterSpacing: -0.87,
  },
  wide: {
    fontSize: 34,
    lineHeight: 41,
    letterSpacing: -1.02,
  },
});

const styles = StyleSheet.create({
  words: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quietWord: {
    opacity: 0.6,
  },
  chips: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: PAGE_MARGIN,
  },
  chip: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 18,
  },
});
