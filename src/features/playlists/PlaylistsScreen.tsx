import { Button } from '@expo/ui';
import { MenuView } from '@expo/ui/community/menu';
import { type ReactElement, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedTextInput } from '@/shared/components/ThemedTextInput';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { SETTINGS_STYLES } from '@/shared/settings-styles';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/shared/theme';
import type { PlaylistSummary } from '@/shared/types/playlist';
import { usePlaylistCollections } from './hooks/use-playlist-collections';
import type { PlaylistCollectionRoute } from './playlist.types';

type PlaylistsScreenProps = {
  readonly isFocused?: boolean;
  readonly onOpenCollection: (collection: PlaylistCollectionRoute) => void;
};

function songCount(count: number): string {
  return `${count} ${count === 1 ? 'song' : 'songs'}`;
}

type CollectionRowOptions = {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly onDelete?: () => void;
};

export function PlaylistsScreen({
  isFocused = true,
  onOpenCollection,
}: PlaylistsScreenProps): ReactElement {
  const theme = useTheme();
  const { activeSource } = useActiveMusicSource(isFocused);
  const collections = usePlaylistCollections(activeSource, isFocused);
  const [isCreateVisible, setIsCreateVisible] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [playlistToDelete, setPlaylistToDelete] = useState<PlaylistSummary | null>(null);
  const [isDeletingPlaylist, setIsDeletingPlaylist] = useState(false);
  const isRemoteSource = activeSource === 'jellyfin' || activeSource === 'subsonic';

  async function handleCreatePlaylist(): Promise<void> {
    if (await collections.create(playlistName)) {
      setPlaylistName('');
      setIsCreateVisible(false);
    }
  }

  async function handleDeletePlaylist(): Promise<void> {
    if (playlistToDelete === null) return;
    setIsDeletingPlaylist(true);
    await collections.deletePlaylist(playlistToDelete.id);
    setIsDeletingPlaylist(false);
    setPlaylistToDelete(null);
  }

  function renderCollectionRow({
    id,
    title,
    subtitle,
    onPress,
    disabled = false,
    onDelete,
  }: CollectionRowOptions) {
    return (
      <View
        style={[
          SETTINGS_STYLES.card,
          styles.collectionRow,
          { backgroundColor: theme.backgroundElement },
        ]}
      >
        {onDelete ? (
          <MenuView
            actions={[
              { id: 'delete-playlist', title: 'Delete', attributes: { destructive: true } },
            ]}
            onPressAction={(event) => {
              if (event.nativeEvent.event === 'delete-playlist') onDelete();
            }}
            style={styles.menuTrigger}
            testID={`playlist-actions-${id}`}
          >
            <View
              accessibilityLabel={`Actions for playlist ${title}`}
              accessibilityRole="button"
              style={styles.menuTriggerContent}
            >
              <ThemedText type="subtitle" themeColor="textSecondary" style={styles.menuDots}>
                ⋮
              </ThemedText>
            </View>
          </MenuView>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onPress}
          style={({ pressed }) => [
            styles.collectionMain,
            pressed && styles.pressed,
            disabled && styles.disabled,
          ]}
          testID={`playlist-collection-${id}`}
        >
          <View style={styles.collectionCopy}>
            <ThemedText type="default" numberOfLines={1} style={styles.collectionTitle}>
              {title}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          </View>
          <ThemedText type="subtitle" themeColor="textSecondary" style={styles.chevron}>
            ›
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  function renderPlaylist(playlist: PlaylistSummary) {
    return renderCollectionRow({
      id: playlist.id,
      title: playlist.name,
      subtitle: songCount(playlist.trackCount),
      onPress: () => {
        if (activeSource === 'jellyfin' || activeSource === 'subsonic') {
          onOpenCollection({
            kind: 'playlist',
            source: activeSource,
            playlistId: playlist.id,
            playlistName: playlist.name,
          });
        }
      },
      onDelete: isRemoteSource ? () => setPlaylistToDelete(playlist) : undefined,
    });
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <FlatList
          data={collections.playlists}
          keyExtractor={(playlist) => playlist.id}
          renderItem={({ item }) => renderPlaylist(item)}
          initialNumToRender={8}
          windowSize={11}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <ThemedText type="title">Playlists</ThemedText>
              {renderCollectionRow({
                id: 'favorites',
                title: 'Favorites',
                subtitle: songCount(collections.favoriteIds.length),
                onPress: () => {
                  if (activeSource !== null) {
                    onOpenCollection({ kind: 'favorites', source: activeSource });
                  }
                },
                disabled: activeSource === null,
              })}

              <View style={styles.sectionHeader}>
                <ThemedText type="default" style={styles.sectionTitle}>
                  Your playlists
                </ThemedText>
                {isRemoteSource ? (
                  <ThemedHost matchContents>
                    <Button
                      label="New playlist"
                      onPress={() => setIsCreateVisible(true)}
                      style={{ paddingHorizontal: Spacing.three, paddingVertical: Spacing.two }}
                      testID="create-playlist-button"
                      variant="filled"
                    />
                  </ThemedHost>
                ) : null}
              </View>
              {collections.isLoading ? <ActivityIndicator color={theme.text} /> : null}
              {collections.error ? (
                <View style={styles.errorRow}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {collections.error}
                  </ThemedText>
                  <Pressable accessibilityRole="button" onPress={collections.refresh}>
                    <ThemedText type="smallBold">Try again</ThemedText>
                  </Pressable>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            !collections.isLoading && collections.playlists.length === 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.emptyMessage}>
                {isRemoteSource
                  ? 'No playlists yet.'
                  : 'Choose Jellyfin or Subsonic to see server playlists.'}
              </ThemedText>
            ) : undefined
          }
        />
      </SafeAreaView>

      {isCreateVisible ? (
        <Modal
          animationType="fade"
          transparent
          visible
          onRequestClose={() => setIsCreateVisible(false)}
        >
          <ThemedView type="backdrop" style={styles.modalBackdrop}>
            <ThemedView type="backgroundElement" style={styles.modalCard}>
              <ThemedText type="smallBold">New playlist</ThemedText>
              <ThemedTextInput
                autoFocus
                onChangeText={setPlaylistName}
                onSubmitEditing={() => void handleCreatePlaylist()}
                placeholder="Playlist name"
                returnKeyType="done"
                style={[styles.input, { borderColor: theme.textSecondary }]}
                value={playlistName}
              />
              <View style={styles.modalActions}>
                <Pressable accessibilityRole="button" onPress={() => setIsCreateVisible(false)}>
                  <ThemedText type="small">Cancel</ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={playlistName.trim().length === 0}
                  onPress={() => void handleCreatePlaylist()}
                >
                  <ThemedText
                    type="smallBold"
                    themeColor={playlistName.trim().length === 0 ? 'textSecondary' : 'text'}
                  >
                    Create
                  </ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          </ThemedView>
        </Modal>
      ) : null}

      {playlistToDelete ? (
        <Modal
          animationType="fade"
          transparent
          visible
          onRequestClose={() => setPlaylistToDelete(null)}
        >
          <ThemedView type="backdrop" style={styles.modalBackdrop}>
            <ThemedView type="backgroundElement" style={styles.modalCard}>
              <ThemedText type="smallBold">Delete “{playlistToDelete.name}”?</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                This removes the playlist from your server.
              </ThemedText>
              <View style={styles.modalActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={isDeletingPlaylist}
                  onPress={() => setPlaylistToDelete(null)}
                >
                  <ThemedText type="small">Cancel</ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={isDeletingPlaylist}
                  onPress={() => void handleDeletePlaylist()}
                  testID="confirm-delete-playlist-button"
                >
                  <ThemedText type="smallBold" themeColor="danger">
                    {isDeletingPlaylist ? 'Deleting…' : 'Delete'}
                  </ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          </ThemedView>
        </Modal>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.four,
    paddingBottom: TabBarHeight + Spacing.three,
    maxWidth: MaxContentWidth,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: Spacing.four,
  },
  listHeader: {
    gap: Spacing.four,
  },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  collectionMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuTrigger: {
    marginRight: Spacing.two,
  },
  menuTriggerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  menuDots: {
    fontSize: 24,
    lineHeight: 24,
  },
  collectionCopy: {
    flex: 1,
    gap: Spacing.two,
  },
  collectionTitle: {
    fontWeight: '700',
  },
  chevron: {
    marginLeft: Spacing.two,
  },
  pressed: {
    opacity: 0.65,
  },
  disabled: {
    opacity: 0.5,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontWeight: '700',
  },
  errorRow: {
    gap: Spacing.two,
  },
  emptyMessage: {
    paddingHorizontal: Spacing.one,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  modalCard: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    padding: Spacing.four,
    borderRadius: Spacing.three,
    gap: Spacing.three,
  },
  input: {
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.four,
  },
});
