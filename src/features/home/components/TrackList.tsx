import { memo } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { TrackActionMenu } from '@/features/offline/components/TrackActionMenu';
import type { TrackDownloadActions } from '@/features/offline/offline.types';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { formatDuration } from '@/shared/utils/format-duration';

type TrackListProps = {
  readonly tracks: readonly Track[];
  readonly currentTrackId: string | null;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly contentPaddingTop: number;
  readonly onLoadMore?: () => void;
  readonly onTrackPress: (track: Track) => void;
  readonly downloadActions?: TrackDownloadActions;
};

function TrackRow({
  track,
  isCurrent,
  onPress,
  downloadActions,
}: {
  readonly track: Track;
  readonly isCurrent: boolean;
  readonly onPress: () => void;
  readonly downloadActions?: TrackDownloadActions;
}) {
  return (
    <View style={[styles.row, isCurrent && styles.rowCurrent]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.rowContent}>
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
      </Pressable>
      {downloadActions ? <TrackActionMenu track={track} actions={downloadActions} /> : null}
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

export const TrackList = memo(function TrackList({
  tracks,
  currentTrackId,
  isLoadingMore,
  hasMore,
  contentPaddingTop,
  onLoadMore,
  onTrackPress,
  downloadActions,
}: TrackListProps) {
  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={{
        paddingTop: contentPaddingTop,
        paddingHorizontal: Spacing.three,
      }}
      data={tracks}
      keyExtractor={(track) => track.id}
      renderItem={({ item }) => (
        <TrackRow
          track={item}
          isCurrent={item.id === currentTrackId}
          onPress={() => onTrackPress(item)}
          downloadActions={downloadActions}
        />
      )}
      ItemSeparatorComponent={Separator}
      onEndReached={hasMore && onLoadMore ? onLoadMore : undefined}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={<ThemedText type="small">No tracks found</ThemedText>}
      ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null}
    />
  );
});

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  rowContent: {
    flex: 1,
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
