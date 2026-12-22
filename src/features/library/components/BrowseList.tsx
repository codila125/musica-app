import { memo, type NamedExoticComponent, type ReactElement, useCallback } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { ALBUM_COLUMN_GAP, albumTileSize } from '@/features/library/album-tile-size';
import type { BrowseRow } from '@/features/library/browse-rows';
import type { LibraryView } from '@/features/library/library-view';
import { LoadingRows } from '@/shared/components/LoadingRows';
import { Spinner } from '@/shared/components/Spinner';
import { useDock } from '@/shared/layout/dock';
import { ROWS_PER_BATCH } from '@/shared/layout/list-batches';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { PAGE_MARGIN } from '@/shared/theme';

import { AlbumTile } from './AlbumTile';
import { ArtistRow } from './ArtistRow';
import { LoadingAlbums } from './LoadingAlbums';

const LIST_END_GAP = 16;

type BrowseListProps = {
  readonly view: Exclude<LibraryView, 'tracks'>;
  readonly rows: readonly BrowseRow[];
  /** Room between a side nav and an open player. */
  readonly pageWidth: number;
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly onLoadMore: () => void;
  readonly onPressRow: (row: BrowseRow) => void;
  /** Words to pick out in names. */
  readonly searchQuery?: string;
  /** Said when there is nothing to list. */
  readonly ListEmptyComponent: ReactElement;
};

/** Albums as a grid of covers, or artists as rows; pressing one opens it. */
export const BrowseList: NamedExoticComponent<BrowseListProps> = memo(function BrowseList({
  view,
  rows,
  pageWidth,
  isLoading,
  isLoadingMore,
  hasMore,
  onLoadMore,
  onPressRow,
  searchQuery,
  ListEmptyComponent,
}: BrowseListProps) {
  const dock = useDock();
  const { albumColumns, trackColumns } = useWindowLayout();
  const isAlbums = view === 'albums';
  const columns = isAlbums ? albumColumns : trackColumns;
  const tileSize = albumTileSize(pageWidth, albumColumns);
  const renderItem = useCallback(
    ({ item }: { readonly item: BrowseRow }) =>
      isAlbums ? (
        <AlbumTile album={item} size={tileSize} searchQuery={searchQuery} onPress={onPressRow} />
      ) : (
        <View style={{ width: pageWidth / columns }}>
          <ArtistRow artist={item} searchQuery={searchQuery} onPress={onPressRow} />
        </View>
      ),
    [columns, isAlbums, onPressRow, pageWidth, searchQuery, tileSize],
  );
  const loading = isAlbums ? (
    <LoadingAlbums columns={columns} tileSize={tileSize} />
  ) : (
    <LoadingRows />
  );

  return (
    <FlatList
      // A list can't change its number of columns once it is on screen.
      key={`${view}-${columns}`}
      numColumns={columns}
      columnWrapperStyle={isAlbums ? styles.albumRow : undefined}
      style={styles.list}
      contentContainerStyle={[
        isAlbums ? styles.albums : null,
        { paddingBottom: dock.nav + dock.player + LIST_END_GAP },
      ]}
      data={rows}
      keyExtractor={(row) => row.id}
      renderItem={renderItem}
      initialNumToRender={isAlbums ? 4 : 12}
      maxToRenderPerBatch={ROWS_PER_BATCH}
      windowSize={5}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onEndReached={hasMore ? onLoadMore : undefined}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={isLoading ? loading : ListEmptyComponent}
      ListFooterComponent={
        isLoadingMore ? (
          <View style={styles.footer}>
            <Spinner size={34} />
          </View>
        ) : undefined
      }
    />
  );
});

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  albums: {
    paddingTop: 14,
    paddingHorizontal: PAGE_MARGIN,
  },
  albumRow: {
    gap: ALBUM_COLUMN_GAP,
    marginBottom: 18,
  },
  footer: {
    alignItems: 'center',
    padding: 16,
  },
});
