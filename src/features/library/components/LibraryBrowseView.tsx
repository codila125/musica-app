import { type ReactElement, useCallback, useMemo } from 'react';

import { fetchAlbumsPage, fetchArtistsPage } from '@/features/library/browse.service';
import { type BrowseRow, toAlbumRow, toArtistRow } from '@/features/library/browse-rows';
import type { BrowseTarget } from '@/features/library/browse-target';
import { useBrowsePages } from '@/features/library/hooks/use-browse-pages';
import type { LibraryView } from '@/features/library/library-view';
import type { RemoteMusicSource } from '@/features/library/remote-connection';
import { BrowseList } from './BrowseList';
import { ListLoadState } from './ListLoadState';

type LibraryBrowseViewProps = {
  readonly view: Exclude<LibraryView, 'tracks'>;
  readonly source: RemoteMusicSource;
  readonly query: string;
  readonly contentPaddingTop: number;
  readonly onOpenAlbum?: (target: BrowseTarget) => void;
  readonly onOpenArtist?: (target: BrowseTarget) => void;
};

/** The albums or artists of a server source, paged and searchable. */
export function LibraryBrowseView({
  view,
  source,
  query,
  contentPaddingTop,
  onOpenAlbum,
  onOpenArtist,
}: LibraryBrowseViewProps): ReactElement {
  const isAlbums = view === 'albums';
  const albums = useBrowsePages(fetchAlbumsPage, { source, query, isEnabled: isAlbums });
  const artists = useBrowsePages(fetchArtistsPage, { source, query, isEnabled: !isAlbums });
  const list = isAlbums ? albums : artists;
  const rows = useMemo<readonly BrowseRow[]>(
    () => (isAlbums ? albums.items.map(toAlbumRow) : artists.items.map(toArtistRow)),
    [albums.items, artists.items, isAlbums],
  );
  const onOpen = isAlbums ? onOpenAlbum : onOpenArtist;
  const handlePressRow = useCallback(
    (row: BrowseRow): void => onOpen?.({ source, id: row.id, name: row.title }),
    [onOpen, source],
  );

  return (
    <ListLoadState
      isLoading={list.isLoading}
      error={list.error}
      contentPaddingTop={contentPaddingTop}
      onRetry={list.retry}
    >
      <BrowseList
        rows={rows}
        isLoadingMore={list.isLoadingMore}
        hasMore={list.hasMore}
        contentPaddingTop={contentPaddingTop}
        emptyLabel={isAlbums ? 'No albums found' : 'No artists found'}
        onLoadMore={list.loadMore}
        onPressRow={handlePressRow}
      />
    </ListLoadState>
  );
}
