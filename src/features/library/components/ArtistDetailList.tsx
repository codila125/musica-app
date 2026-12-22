import { type ReactElement, useCallback } from 'react';
import { SectionList, type SectionListData, StyleSheet } from 'react-native';

import { type TrackRowHandlers, useTrackRows } from '@/features/home/hooks/use-track-rows';
import {
  ARTIST_PREVIEW_SIZE,
  type ArtistListItem,
  type ArtistSection,
  type ArtistSectionData,
} from '@/features/library/artist-sections';
import type { BrowseRow } from '@/features/library/browse-rows';
import { Button } from '@/shared/components/Button';
import { ListMessage } from '@/shared/components/ListMessage';
import { LoadingRows } from '@/shared/components/LoadingRows';
import { ThemedText } from '@/shared/components/ThemedText';
import { useDock } from '@/shared/layout/dock';
import { PAGE_MARGIN } from '@/shared/theme';

import { AlbumRow } from './AlbumRow';

type ArtistDetailListProps = TrackRowHandlers & {
  readonly sections: readonly ArtistSectionData[];
  readonly isLoading: boolean;
  /** Scrolls away with the list: the portrait, name and buttons. */
  readonly hero: ReactElement;
  readonly onPressAlbum: (row: BrowseRow) => void;
  readonly onShowAll: (section: ArtistSection) => void;
};

type ListSection = SectionListData<ArtistListItem, ArtistSectionData>;

/** Every preview with its heading and button, so the collapsed page renders in one pass. */
const COLLAPSED_ROW_COUNT = 3 * (ARTIST_PREVIEW_SIZE + 2);
const LIST_END_GAP = 16;

function itemKey(item: ArtistListItem): string {
  return item.kind === 'album' ? `album:${item.row.id}` : `track:${item.track.id}`;
}

function renderSectionHeader({ section }: { readonly section: ListSection }): ReactElement {
  return (
    <ThemedText type="section" accessibilityRole="header" style={styles.heading}>
      {section.title}
    </ThemedText>
  );
}

/** An artist's songs then albums, each section ending in "Show all" while items are hidden. */
export function ArtistDetailList({
  sections,
  isLoading,
  hero,
  onPressAlbum,
  onShowAll,
  ...handlers
}: ArtistDetailListProps): ReactElement {
  const dock = useDock();
  const { renderTrackRow, menu } = useTrackRows(handlers);
  const renderItem = useCallback(
    ({ item }: { readonly item: ArtistListItem }) =>
      item.kind === 'album' ? (
        <AlbumRow row={item.row} onPress={onPressAlbum} />
      ) : (
        renderTrackRow(item.track)
      ),
    [onPressAlbum, renderTrackRow],
  );
  const renderSectionFooter = useCallback(
    ({ section }: { readonly section: ListSection }) =>
      section.hiddenCount > 0 ? (
        <Button
          label="Show all"
          accessibilityLabel={`Show all: ${section.title}`}
          size="small"
          onPress={() => onShowAll(section.key)}
          style={styles.showAll}
        />
      ) : null,
    [onShowAll],
  );

  return (
    <>
      <SectionList
        style={styles.list}
        contentContainerStyle={{ paddingBottom: dock.nav + dock.player + LIST_END_GAP }}
        sections={sections}
        keyExtractor={itemKey}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        renderSectionFooter={renderSectionFooter}
        stickySectionHeadersEnabled={false}
        initialNumToRender={COLLAPSED_ROW_COUNT}
        ListHeaderComponent={hero}
        ListEmptyComponent={
          isLoading ? (
            <LoadingRows />
          ) : (
            <ListMessage
              title="Nothing here"
              message="This artist has no songs or albums on your server."
            />
          )
        }
      />
      {menu}
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  heading: {
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: PAGE_MARGIN,
  },
  showAll: {
    alignSelf: 'flex-start',
    marginTop: 6,
    marginBottom: 12,
    marginLeft: PAGE_MARGIN,
  },
});
