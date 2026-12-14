import { memo, type NamedExoticComponent, type ReactElement, useCallback } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import {
  TrackActionMenu,
  type TrackMenuAction,
} from '@/features/offline/components/TrackActionMenu';
import type { TrackDownloadActions } from '@/features/offline/offline.types';
import { ListSeparator } from '@/shared/components/ListSeparator';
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
  readonly onPlayNext?: (track: Track) => void;
  readonly downloadActions?: TrackDownloadActions;
  readonly getTrackActions?: (track: Track) => readonly TrackMenuAction[];
};

/** What a track row needs to play, highlight and offer actions for its track. */
export type TrackRowHandlers = Pick<
  TrackListProps,
  'currentTrackId' | 'onTrackPress' | 'onPlayNext' | 'downloadActions' | 'getTrackActions'
>;

const TrackRow = memo(function TrackRow({
  track,
  isCurrent,
  onTrackPress,
  onPlayNext,
  downloadActions,
  additionalActions,
}: {
  readonly track: Track;
  readonly isCurrent: boolean;
  readonly onTrackPress: (track: Track) => void;
  readonly onPlayNext?: (track: Track) => void;
  readonly downloadActions?: TrackDownloadActions;
  readonly additionalActions?: readonly TrackMenuAction[];
}) {
  return (
    <View style={[styles.row, isCurrent && styles.rowCurrent]}>
      <Pressable
        accessibilityRole="button"
        onPress={() => onTrackPress(track)}
        style={styles.rowContent}
      >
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
      {downloadActions || onPlayNext || (additionalActions?.length ?? 0) > 0 ? (
        <TrackActionMenu
          track={track}
          downloadActions={downloadActions}
          onPlayNext={onPlayNext}
          additionalActions={additionalActions}
        />
      ) : null}
    </View>
  );
});

/** A track row that highlights the playing track and offers "Play next" for the others. */
export function TrackListRow({
  track,
  currentTrackId,
  onTrackPress,
  onPlayNext,
  downloadActions,
  getTrackActions,
}: TrackRowHandlers & { readonly track: Track }): ReactElement {
  const isCurrent = track.id === currentTrackId;
  const canPlayNext = currentTrackId !== null && !isCurrent;
  return (
    <TrackRow
      track={track}
      isCurrent={isCurrent}
      onTrackPress={onTrackPress}
      onPlayNext={canPlayNext ? onPlayNext : undefined}
      downloadActions={downloadActions}
      additionalActions={getTrackActions?.(track)}
    />
  );
}

export const TrackList: NamedExoticComponent<TrackListProps> = memo(function TrackList({
  tracks,
  currentTrackId,
  isLoadingMore,
  hasMore,
  contentPaddingTop,
  onLoadMore,
  onTrackPress,
  onPlayNext,
  downloadActions,
  getTrackActions,
}: TrackListProps) {
  const renderItem = useCallback(
    ({ item }: { readonly item: Track }) => (
      <TrackListRow
        track={item}
        currentTrackId={currentTrackId}
        onTrackPress={onTrackPress}
        onPlayNext={onPlayNext}
        downloadActions={downloadActions}
        getTrackActions={getTrackActions}
      />
    ),
    [currentTrackId, downloadActions, getTrackActions, onPlayNext, onTrackPress],
  );

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={{
        flexGrow: tracks.length === 0 ? 1 : 0,
        paddingTop: contentPaddingTop,
        paddingHorizontal: Spacing.three,
      }}
      data={tracks}
      keyExtractor={(track) => track.playlistEntryId ?? track.id}
      renderItem={renderItem}
      initialNumToRender={8}
      windowSize={11}
      ItemSeparatorComponent={ListSeparator}
      onEndReached={hasMore && onLoadMore ? onLoadMore : undefined}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={
        <View testID="empty-track-list" style={styles.emptyState}>
          <ThemedText type="small">No tracks found</ThemedText>
        </View>
      }
      ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : undefined}
    />
  );
});

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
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
  footer: {
    paddingVertical: Spacing.three,
  },
});
