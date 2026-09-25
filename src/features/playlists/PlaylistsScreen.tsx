import { Button, Host } from '@expo/ui';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useActiveMusicSource } from '@/features/library/hooks/use-active-music-source';
import { ThemedText } from '@/shared/components/ThemedText';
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

export function PlaylistsScreen({ isFocused = true, onOpenCollection }: PlaylistsScreenProps) {
  const theme = useTheme();
  const { activeSource } = useActiveMusicSource(isFocused);
  const collections = usePlaylistCollections(activeSource, isFocused);
  const [isCreateVisible, setIsCreateVisible] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const isRemoteSource = activeSource === 'jellyfin' || activeSource === 'subsonic';

  async function handleCreatePlaylist(): Promise<void> {
    if (await collections.create(playlistName)) {
      setPlaylistName('');
      setIsCreateVisible(false);
    }
  }

  function renderCollectionRow(
    id: string,
    title: string,
    subtitle: string,
    onPress: () => void,
    disabled = false,
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          SETTINGS_STYLES.card,
          styles.collectionRow,
          { backgroundColor: theme.backgroundElement },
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
    );
  }

  function renderPlaylist(playlist: PlaylistSummary) {
    return renderCollectionRow(playlist.id, playlist.name, songCount(playlist.trackCount), () => {
      if (activeSource === 'jellyfin' || activeSource === 'subsonic') {
        onOpenCollection({
          kind: 'playlist',
          source: activeSource,
          playlistId: playlist.id,
          playlistName: playlist.name,
        });
      }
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
              {renderCollectionRow(
                'favorites',
                'Favorites',
                songCount(collections.favoriteIds.length),
                () => {
                  if (activeSource !== null) {
                    onOpenCollection({ kind: 'favorites', source: activeSource });
                  }
                },
                activeSource === null,
              )}

              <View style={styles.sectionHeader}>
                <ThemedText type="default" style={styles.sectionTitle}>
                  Your playlists
                </ThemedText>
                {isRemoteSource ? (
                  <Host matchContents>
                    <Button
                      label="New playlist"
                      onPress={() => setIsCreateVisible(true)}
                      style={{ paddingHorizontal: Spacing.three, paddingVertical: Spacing.two }}
                      testID="create-playlist-button"
                      variant="filled"
                    />
                  </Host>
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
            ) : null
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
          <View style={styles.modalBackdrop}>
            <ThemedView type="backgroundElement" style={styles.modalCard}>
              <ThemedText type="smallBold">New playlist</ThemedText>
              <TextInput
                autoFocus
                onChangeText={setPlaylistName}
                onSubmitEditing={() => void handleCreatePlaylist()}
                placeholder="Playlist name"
                placeholderTextColor={theme.textSecondary}
                returnKeyType="done"
                style={[styles.input, { color: theme.text, borderColor: theme.textSecondary }]}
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
          </View>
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
    justifyContent: 'space-between',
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
    backgroundColor: '#00000080',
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
