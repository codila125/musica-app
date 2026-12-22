import { useMemo } from 'react';

import { fetchAlbumsPage, fetchArtistsPage } from '@/features/library/browse.service';
import { type BrowseRow, toAlbumRow, toArtistRow } from '@/features/library/browse-rows';
import type { MusicSource } from '@/features/library/library.types';
import { LibraryView } from '@/features/library/library-view';

import { useBrowsePages } from './use-browse-pages';
import type { PagedList } from './use-paged-list';

type LibraryBrowseOptions = {
  readonly source: MusicSource | null;
  readonly view: LibraryView;
  readonly query: string;
};

/** The albums or artists of a server, paged and searchable; idle while songs are shown. */
export function useLibraryBrowse({
  source,
  view,
  query,
}: LibraryBrowseOptions): Omit<PagedList<BrowseRow>, 'removeItems'> {
  const isAlbums = view === LibraryView.Albums;
  const albums = useBrowsePages(fetchAlbumsPage, { source, query, isEnabled: isAlbums });
  const artists = useBrowsePages(fetchArtistsPage, {
    source,
    query,
    isEnabled: view === LibraryView.Artists,
  });
  const items = useMemo<readonly BrowseRow[]>(
    () => (isAlbums ? albums.items.map(toAlbumRow) : artists.items.map(toArtistRow)),
    [albums.items, artists.items, isAlbums],
  );
  return { ...(isAlbums ? albums : artists), items };
}
