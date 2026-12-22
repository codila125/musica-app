import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { type BrowseTitleSize, browseTitleSize } from '@/features/library/browse-title';
import { Button } from '@/shared/components/Button';
import { GrainedText } from '@/shared/components/GrainedText';
import { IconButton } from '@/shared/components/IconButton';
import { ThemedText } from '@/shared/components/ThemedText';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { PAGE_MARGIN } from '@/shared/theme';

const PHONE_TITLES = { large: 'title', medium: 'songTitle', small: 'sheetTitle' } as const;
const WIDE_TITLES = { large: 'headline', medium: 'title', small: 'songTitle' } as const satisfies {
  readonly [size in BrowseTitleSize]: string;
};

type BrowseHeroProps = {
  readonly title: string;
  /** Empty until something is known; its line keeps its place. */
  readonly details: string;
  readonly picture: ReactElement;
  readonly isPlaying: boolean;
  /** Whether there are songs to play. */
  readonly hasSongs: boolean;
  readonly onPressPlay: () => void;
  readonly onPressShuffle: () => void;
};

/** The top of an album or artist page. The words sit beside the picture when there is room. */
export function BrowseHero({
  title,
  details,
  picture,
  isPlaying,
  hasSongs,
  onPressPlay,
  onPressShuffle,
}: BrowseHeroProps): ReactElement {
  const { windowClass } = useWindowLayout();
  const isPhone = windowClass === 'phone';
  const titleSize = browseTitleSize(title, windowClass);
  const playLabel = isPlaying ? 'Pause' : 'Play';
  const playGlyph = isPlaying ? 'pause' : 'play';
  const words = (
    <>
      <GrainedText
        type={isPhone ? PHONE_TITLES[titleSize] : WIDE_TITLES[titleSize]}
        accessibilityRole="header"
        numberOfLines={2}
      >
        {title}
      </GrainedText>
      <ThemedText
        themeColor="textSecondary"
        numberOfLines={2}
        style={isPhone ? styles.details : styles.wideDetails}
      >
        {details === '' ? ' ' : details}
      </ThemedText>
    </>
  );
  const shuffleButton = (
    <IconButton
      glyph="shuffle"
      label={`Shuffle ${title}`}
      size={isPhone ? 50 : 44}
      material="surface"
      isDisabled={!hasSongs}
      onPress={onPressShuffle}
    />
  );

  if (!isPhone) {
    return (
      <View style={styles.wide}>
        {picture}
        <View style={styles.words}>
          {words}
          <View style={styles.wideButtons}>
            <Button
              label={playLabel}
              accessibilityLabel={`${playLabel} ${title}`}
              glyph={playGlyph}
              variant="primary"
              isDisabled={!hasSongs}
              onPress={onPressPlay}
            />
            {shuffleButton}
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.phone}>
      {picture}
      <View style={styles.titleRow}>
        <View style={styles.words}>{words}</View>
        {shuffleButton}
        <IconButton
          glyph={playGlyph}
          glyphSize={32}
          label={`${playLabel} ${title}`}
          size={58}
          color="onAccent"
          material="primary"
          isDisabled={!hasSongs}
          onPress={onPressPlay}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  phone: {
    paddingTop: 6,
    paddingBottom: 14,
    paddingHorizontal: PAGE_MARGIN,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 18,
  },
  words: {
    flex: 1,
  },
  details: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: 2,
  },
  wide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
    paddingTop: 6,
    paddingBottom: 22,
    paddingHorizontal: PAGE_MARGIN,
  },
  wideDetails: {
    fontSize: 16,
    lineHeight: 22,
    marginTop: 4,
  },
  wideButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
  },
});
