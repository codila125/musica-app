import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/shared/components/Button';
import { Glyph } from '@/shared/components/Glyph';
import { GrainedText } from '@/shared/components/GrainedText';
import { IconButton } from '@/shared/components/IconButton';
import { RecordDisc } from '@/shared/components/RecordDisc';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { PAGE_MARGIN } from '@/shared/theme';

const RECORD_SIZE = 212;
/** On a phone the record runs off the right edge; elsewhere all of it shows. */
const PHONE_RECORD = { right: -46, top: 8 } as const;
const WIDE_RECORD = { right: PAGE_MARGIN, top: 0 } as const;
const TITLE_GAP = 6;

/** How far the record rises beside the page's header, above where the hero starts. */
export const HERO_OVERLAP = 14;

type CollectionHeroProps = {
  readonly title: string;
  readonly isFavorites: boolean;
  /** Cover for the record's label. */
  readonly artworkUrl?: string;
  /** The order of the songs and how many there are. */
  readonly children: ReactNode;
  /** Whether one of the songs here is sounding. */
  readonly isPlaying: boolean;
  readonly isShuffling: boolean;
  /** True while there is nothing to play. */
  readonly isDisabled: boolean;
  readonly onPressShuffle: () => void;
  readonly onPressPlay: () => void;
};

/** The top of Favorites or a playlist: its name, its record and the ways to play it. */
export function CollectionHero({
  title,
  isFavorites,
  artworkUrl,
  children,
  isPlaying,
  isShuffling,
  isDisabled,
  onPressShuffle,
  onPressPlay,
}: CollectionHeroProps): ReactElement {
  const record = useWindowLayout().windowClass === 'phone' ? PHONE_RECORD : WIDE_RECORD;
  const playLabel = isPlaying ? 'Pause' : 'Play';
  return (
    <View>
      <View style={styles.hero}>
        <View style={[styles.record, record]}>
          <RecordDisc size={RECORD_SIZE} artworkUrl={artworkUrl} />
        </View>
        <View style={[styles.name, { marginRight: RECORD_SIZE + record.right + TITLE_GAP }]}>
          {isFavorites ? <Glyph name="favorite-filled" size={34} /> : null}
          <GrainedText
            type="title"
            accessibilityRole="header"
            numberOfLines={3}
            style={styles.title}
          >
            {title}
          </GrainedText>
        </View>
      </View>
      <View style={styles.controls}>
        <View style={styles.order}>{children}</View>
        <View style={styles.buttons}>
          <IconButton
            glyph="shuffle"
            glyphSize={23}
            label={`Shuffle ${title}`}
            material="surface"
            isDisabled={isDisabled || isShuffling}
            accessibilityState={{ busy: isShuffling }}
            onPress={onPressShuffle}
          />
          <Button
            label={playLabel}
            accessibilityLabel={`${playLabel} ${title}`}
            glyph={isPlaying ? 'pause' : 'play'}
            variant="primary"
            isDisabled={isDisabled}
            onPress={onPressPlay}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: 200 + HERO_OVERLAP,
    justifyContent: 'flex-end',
  },
  record: {
    position: 'absolute',
  },
  name: {
    gap: 6,
    marginLeft: PAGE_MARGIN,
    marginBottom: 14,
  },
  title: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.6,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 16,
    paddingBottom: 12,
    paddingHorizontal: PAGE_MARGIN,
  },
  order: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
