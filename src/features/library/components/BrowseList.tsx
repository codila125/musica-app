import { memo, type NamedExoticComponent, useCallback } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import type { BrowseRow } from '@/features/library/browse-rows';
import { ListSeparator } from '@/shared/components/ListSeparator';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { Spacing } from '@/shared/theme';

type BrowseListProps = {
  readonly rows: readonly BrowseRow[];
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly contentPaddingTop: number;
  readonly emptyLabel: string;
  readonly onLoadMore?: () => void;
  readonly onPressRow: (row: BrowseRow) => void;
};

/** One album or artist row; pressing it opens that album or artist. */
type BrowseRowItemProps = {
  readonly row: BrowseRow;
  readonly onPressRow: (row: BrowseRow) => void;
};

export const BrowseRowItem: NamedExoticComponent<BrowseRowItemProps> = memo(function BrowseRowItem({
  row,
  onPressRow,
}: BrowseRowItemProps) {
  return (
    <Pressable accessibilityRole="button" onPress={() => onPressRow(row)} style={styles.row}>
      <TrackArtwork track={row} />
      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {row.title}
        </ThemedText>
        {row.subtitle ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {row.subtitle}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
});

/** A paged list of albums or artists; pressing a row opens it. */
export const BrowseList: NamedExoticComponent<BrowseListProps> = memo(function BrowseList({
  rows,
  isLoadingMore,
  hasMore,
  contentPaddingTop,
  emptyLabel,
  onLoadMore,
  onPressRow,
}: BrowseListProps) {
  const renderItem = useCallback(
    ({ item }: { readonly item: BrowseRow }) => (
      <BrowseRowItem row={item} onPressRow={onPressRow} />
    ),
    [onPressRow],
  );

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={{
        flexGrow: rows.length === 0 ? 1 : 0,
        paddingTop: contentPaddingTop,
        paddingHorizontal: Spacing.three,
      }}
      data={rows}
      keyExtractor={(row) => row.id}
      renderItem={renderItem}
      initialNumToRender={8}
      windowSize={11}
      ItemSeparatorComponent={ListSeparator}
      onEndReached={hasMore && onLoadMore ? onLoadMore : undefined}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={
        <View style={styles.emptyState}>
          <ThemedText type="small">{emptyLabel}</ThemedText>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  text: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  footer: {
    paddingVertical: Spacing.three,
  },
});
