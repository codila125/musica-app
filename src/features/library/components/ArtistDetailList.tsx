import { type ReactElement, useCallback } from 'react';
import { Pressable, SectionList, type SectionListData, StyleSheet, View } from 'react-native';

import { TrackListRow, type TrackRowHandlers } from '@/features/home/components/TrackList';
import {
  ARTIST_PREVIEW_SIZE,
  type ArtistListItem,
  type ArtistSection,
  type ArtistSectionData,
} from '@/features/library/artist-sections';
import type { BrowseRow } from '@/features/library/browse-rows';
import { ListSeparator } from '@/shared/components/ListSeparator';
import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';
import { BrowseRowItem } from './BrowseList';

type ArtistDetailListProps = TrackRowHandlers & {
  readonly sections: readonly ArtistSectionData[];
  readonly contentPaddingTop: number;
  readonly onPressAlbum: (row: BrowseRow) => void;
  readonly onShowAll: (section: ArtistSection) => void;
};

type ListSection = SectionListData<ArtistListItem, ArtistSectionData>;

/** Both previews with their headers and footers, so the collapsed page renders in one pass. */
const COLLAPSED_ROW_COUNT = 2 * (ARTIST_PREVIEW_SIZE + 2);

function itemKey(item: ArtistListItem): string {
  return item.kind === 'album' ? `album:${item.row.id}` : `track:${item.track.id}`;
}

/** An artist's albums then tracks, each section ending in "Show all" while items are hidden. */
export function ArtistDetailList({
  sections,
  contentPaddingTop,
  onPressAlbum,
  onShowAll,
  currentTrackId,
  onTrackPress,
  onPlayNext,
  downloadActions,
  getTrackActions,
}: ArtistDetailListProps): ReactElement {
  const renderItem = useCallback(
    ({ item }: { readonly item: ArtistListItem }) =>
      item.kind === 'album' ? (
        <BrowseRowItem row={item.row} onPressRow={onPressAlbum} />
      ) : (
        <TrackListRow
          track={item.track}
          currentTrackId={currentTrackId}
          onTrackPress={onTrackPress}
          onPlayNext={onPlayNext}
          downloadActions={downloadActions}
          getTrackActions={getTrackActions}
        />
      ),
    [currentTrackId, downloadActions, getTrackActions, onPlayNext, onPressAlbum, onTrackPress],
  );
  const renderSectionHeader = useCallback(
    ({ section }: { readonly section: ListSection }) => (
      <ThemedText type="subtitle" style={styles.heading}>
        {section.title}
      </ThemedText>
    ),
    [],
  );
  const renderSectionFooter = useCallback(
    ({ section }: { readonly section: ListSection }) =>
      section.hiddenCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onShowAll(section.key)}
          style={styles.showAll}
        >
          <ThemedText type="smallBold" themeColor="textSecondary">
            Show all
          </ThemedText>
        </Pressable>
      ) : null,
    [onShowAll],
  );

  return (
    <SectionList
      style={styles.list}
      contentContainerStyle={{
        flexGrow: sections.length === 0 ? 1 : 0,
        paddingTop: contentPaddingTop,
        paddingHorizontal: Spacing.three,
      }}
      sections={sections}
      keyExtractor={itemKey}
      renderItem={renderItem}
      renderSectionHeader={renderSectionHeader}
      renderSectionFooter={renderSectionFooter}
      stickySectionHeadersEnabled={false}
      initialNumToRender={COLLAPSED_ROW_COUNT}
      ItemSeparatorComponent={ListSeparator}
      ListEmptyComponent={
        <View style={styles.emptyState}>
          <ThemedText type="small">No albums or tracks found</ThemedText>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  heading: {
    paddingTop: Spacing.four,
    paddingBottom: Spacing.two,
  },
  showAll: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.three,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
});
