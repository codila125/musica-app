import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';

type TrackListProps = {
  readonly tracks: readonly Track[];
  readonly currentTrackId: string | null;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly contentPaddingTop: number;
  readonly contentPaddingBottom: number;
  readonly onLoadMore: () => void;
  readonly onTrackPress: (track: Track) => void;
};

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function TrackRow({
  track,
  isCurrent,
  onPress,
}: {
  readonly track: Track;
  readonly isCurrent: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, isCurrent && styles.rowCurrent]}
    >
      <View style={styles.rowContent}>
        <TrackArtwork track={track} />
        <ThemedText type="smallBold" numberOfLines={1} style={styles.rowTitle}>
          {track.title}
        </ThemedText>
        {track.format ? (
          <ThemedText type="small" themeColor="textSecondary">
            {track.format}
          </ThemedText>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary">
          {formatDuration(track.durationMs)}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

export function TrackList({
  tracks,
  currentTrackId,
  isLoadingMore,
  hasMore,
  contentPaddingTop,
  contentPaddingBottom,
  onLoadMore,
  onTrackPress,
}: TrackListProps) {
  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={{
        paddingTop: contentPaddingTop,
        paddingBottom: contentPaddingBottom,
        paddingHorizontal: Spacing.three,
      }}
      data={tracks}
      keyExtractor={(track) => track.id}
      renderItem={({ item }) => (
        <TrackRow
          track={item}
          isCurrent={item.id === currentTrackId}
          onPress={() => onTrackPress(item)}
        />
      )}
      ItemSeparatorComponent={Separator}
      onEndReached={hasMore ? onLoadMore : undefined}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={<ThemedText type="small">No tracks found</ThemedText>}
      ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  row: {
    paddingVertical: Spacing.three,
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  rowCurrent: {
    opacity: 0.6,
  },
  rowTitle: {
    flex: 1,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    opacity: 0.2,
    backgroundColor: '#808080',
  },
  footer: {
    paddingVertical: Spacing.three,
  },
});
