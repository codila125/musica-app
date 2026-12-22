import { type ReactElement, useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import { Button } from '@/shared/components/Button';
import { LoadingRows } from '@/shared/components/LoadingRows';
import { MessagePage } from '@/shared/components/MessagePage';
import { Page } from '@/shared/components/Page';
import { TitleHeader } from '@/shared/components/PageHeader';
import { ThemedText } from '@/shared/components/ThemedText';
import { useDock } from '@/shared/layout/dock';
import { ROWS_PER_BATCH } from '@/shared/layout/list-batches';
import type { SheetAnchor } from '@/shared/overlays/sheet-position';
import { PAGE_MARGIN } from '@/shared/theme';
import type { PlaylistSummary } from '@/shared/types/playlist';

import { FavoritesCard } from './components/FavoritesCard';
import { FirstPlaylistRow } from './components/FirstPlaylistRow';
import { PlaylistRow } from './components/PlaylistRow';
import { PlaylistSheet, type PlaylistSheetContent } from './components/PlaylistSheet';
import { usePlaylistCollections } from './hooks/use-playlist-collections';
import type { PlaylistCollectionRoute } from './playlist.types';

const LIST_END_GAP = 16;

type PlaylistsScreenProps = {
  readonly isFocused?: boolean;
  readonly onOpenCollection: (collection: PlaylistCollectionRoute) => void;
};

/** Favorites first, then the server's playlists. */
export function PlaylistsScreen({
  isFocused = true,
  onOpenCollection,
}: PlaylistsScreenProps): ReactElement {
  const dock = useDock();
  const { activeSource } = useActiveMusicSource(isFocused);
  const collections = usePlaylistCollections(activeSource, isFocused);
  const { isLoading } = collections;
  const [sheetContent, setSheetContent] = useState<PlaylistSheetContent>({ kind: 'create' });
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // A change that failed is explained in its sheet; only a failed load takes over the page.
  const [hasChangeFailed, setHasChangeFailed] = useState(false);
  const playlistSource =
    activeSource === 'jellyfin' || activeSource === 'subsonic' ? activeSource : null;

  if (isLoading && hasChangeFailed) setHasChangeFailed(false);

  const openSheet = useCallback((content: PlaylistSheetContent): void => {
    setSheetContent(content);
    setIsSheetOpen(true);
  }, []);
  const handleOpenPlaylist = useCallback(
    ({ id, name }: PlaylistSummary): void => {
      if (playlistSource === null) return;
      onOpenCollection({
        kind: 'playlist',
        source: playlistSource,
        playlistId: id,
        playlistName: name,
      });
    },
    [onOpenCollection, playlistSource],
  );
  const handleOpenMenu = useCallback(
    (playlist: PlaylistSummary, anchor: SheetAnchor): void =>
      openSheet({ kind: 'menu', playlist, anchor }),
    [openSheet],
  );
  const renderPlaylist = useCallback(
    ({ item }: { readonly item: PlaylistSummary }) => (
      <PlaylistRow playlist={item} onPress={handleOpenPlaylist} onOpenMenu={handleOpenMenu} />
    ),
    [handleOpenMenu, handleOpenPlaylist],
  );

  const noteOutcome = async (change: Promise<boolean>): Promise<boolean> => {
    const isSaved = await change;
    setHasChangeFailed(!isSaved);
    return isSaved;
  };

  if (collections.error !== null && !hasChangeFailed && !isSheetOpen) {
    return (
      <MessagePage
        mood="failure"
        title="Can’t load your playlists"
        message="Check that your server is on and this phone is connected."
        action={{ label: 'Try again', onPress: () => collections.refresh() }}
      />
    );
  }

  return (
    <Page>
      <TitleHeader title="Playlists">
        {playlistSource === null ? null : (
          <Button
            testID="create-playlist-button"
            accessibilityLabel="New playlist"
            label="New"
            glyph="add"
            variant="primary"
            size="medium"
            onPress={() => openSheet({ kind: 'create' })}
          />
        )}
      </TitleHeader>
      <FlatList
        data={collections.playlists}
        keyExtractor={(playlist) => playlist.id}
        renderItem={renderPlaylist}
        initialNumToRender={8}
        maxToRenderPerBatch={ROWS_PER_BATCH}
        windowSize={7}
        style={styles.list}
        contentContainerStyle={{ paddingBottom: dock.nav + dock.player + LIST_END_GAP }}
        ListHeaderComponent={
          <View>
            <FavoritesCard
              songCount={
                isLoading || activeSource === null ? undefined : collections.favoriteIds.length
              }
              isDisabled={activeSource === null}
              onPress={() => {
                if (activeSource !== null) {
                  onOpenCollection({ kind: 'favorites', source: activeSource });
                }
              }}
            />
            <ThemedText type="section" accessibilityRole="header" style={styles.section}>
              Your playlists
            </ThemedText>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <LoadingRows />
          ) : playlistSource === null ? (
            <ThemedText themeColor="textSecondary" style={styles.noServer}>
              Playlists live on your server. Choose Jellyfin or Subsonic in Settings to see them.
            </ThemedText>
          ) : (
            <FirstPlaylistRow onPress={() => openSheet({ kind: 'create' })} />
          )
        }
      />
      <PlaylistSheet
        isOpen={isSheetOpen}
        content={sheetContent}
        onChangeContent={setSheetContent}
        onClose={() => setIsSheetOpen(false)}
        onCreate={(name) => noteOutcome(collections.create(name))}
        onDelete={(playlistId) => noteOutcome(collections.deletePlaylist(playlistId))}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  section: {
    marginTop: 28,
    marginBottom: 12,
    marginHorizontal: PAGE_MARGIN,
  },
  noServer: {
    marginHorizontal: PAGE_MARGIN,
  },
});
