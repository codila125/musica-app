import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { RecordDisc } from '@/shared/components/RecordDisc';
import { ThemedText } from '@/shared/components/ThemedText';
import type { PlaylistSummary } from '@/shared/types/playlist';
import { formatSongCount } from '@/shared/utils/format-song-count';

type PlaylistSummaryLineProps = {
  readonly playlist: PlaylistSummary;
  /** `heading` is the top of the playlist's own menu. */
  readonly role?: 'row' | 'heading';
};

/** A playlist's record, name and size, side by side. */
export function PlaylistSummaryLine({
  playlist,
  role = 'row',
}: PlaylistSummaryLineProps): ReactElement {
  const isHeading = role === 'heading';
  return (
    <View style={styles.line}>
      <RecordDisc size={64} />
      <View style={styles.words}>
        <ThemedText
          type={isHeading ? 'section' : 'name'}
          accessibilityRole={isHeading ? 'header' : undefined}
          numberOfLines={isHeading ? 2 : 1}
        >
          {playlist.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.count}>
          {formatSongCount(playlist.trackCount)}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  words: {
    flex: 1,
  },
  count: {
    fontSize: 14,
    lineHeight: 19,
  },
});
