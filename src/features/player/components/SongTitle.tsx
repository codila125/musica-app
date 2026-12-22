import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import type { DockedPlayer } from '@/features/player/player-dock.store';
import { GrainedText } from '@/shared/components/GrainedText';
import { ThemedText } from '@/shared/components/ThemedText';

import { LikeButton } from './LikeButton';
import { TITLE_HEIGHT } from './player-layout';

type SongTitleProps = {
  readonly player: DockedPlayer;
  /** Beside a small cover, rather than under a big one. */
  readonly isCompact: boolean;
  /** How many lines a long title may take. */
  readonly lines: 1 | 2;
};

/** The song, its artist, and the heart that ends on the same line as the cover. */
export function SongTitle({ player, isCompact, lines }: SongTitleProps): ReactElement {
  const { track, isLiked, onPressLike } = player;
  return (
    <View style={[styles.row, isCompact ? styles.compactRow : null]}>
      <View style={styles.words}>
        {isCompact ? (
          <ThemedText type="lead" numberOfLines={1} style={styles.compactTitle}>
            {track.title}
          </ThemedText>
        ) : (
          <GrainedText type="songTitle" numberOfLines={lines}>
            {track.title}
          </GrainedText>
        )}
        {track.artist ? (
          <ThemedText
            themeColor="textSecondary"
            numberOfLines={1}
            style={isCompact ? styles.compactArtist : styles.artist}
          >
            {track.artist}
          </ThemedText>
        ) : null}
      </View>
      {isLiked !== undefined && onPressLike ? (
        <View style={isCompact ? styles.compactHeart : styles.heart}>
          <LikeButton
            key={track.id}
            isLiked={isLiked}
            size={isCompact ? 26 : 30}
            onPress={onPressLike}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
  },
  compactRow: {
    alignItems: 'center',
  },
  words: {
    flex: 1,
    gap: 2,
  },
  compactTitle: {
    lineHeight: 22,
    fontWeight: 600,
  },
  artist: {
    fontSize: 16,
    lineHeight: 22,
  },
  compactArtist: {
    fontSize: 14,
    lineHeight: 19,
  },
  // The tap area is larger than the heart; this lines the drawn heart up with the margin.
  heart: {
    height: TITLE_HEIGHT,
    justifyContent: 'center',
    marginRight: -7,
  },
  compactHeart: {
    marginRight: -9,
  },
});
