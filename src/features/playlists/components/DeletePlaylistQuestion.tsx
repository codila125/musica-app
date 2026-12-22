import { type ReactElement, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/shared/components/Button';
import { Eclipse } from '@/shared/components/Eclipse';
import { ThemedText } from '@/shared/components/ThemedText';

type DeletePlaylistQuestionProps = {
  readonly playlistName: string;
  /** Resolves to whether the playlist was deleted. */
  readonly onDelete: () => Promise<boolean>;
  readonly onDeleted: () => void;
  readonly onCancel: () => void;
};

/** What a sheet asks before a playlist is deleted. */
export function DeletePlaylistQuestion({
  playlistName,
  onDelete,
  onDeleted,
  onCancel,
}: DeletePlaylistQuestionProps): ReactElement {
  const [status, setStatus] = useState<'asking' | 'deleting' | 'failed'>('asking');
  const isDeleting = status === 'deleting';

  const handleDelete = async (): Promise<void> => {
    setStatus('deleting');
    if (await onDelete()) onDeleted();
    else setStatus('failed');
  };

  return (
    <View style={styles.question}>
      <Eclipse size={88} glyph="delete" />
      <ThemedText
        type="songTitle"
        accessibilityRole="header"
        numberOfLines={3}
        style={styles.title}
      >
        Delete “{playlistName}”?
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.message}>
        This removes the playlist from your server. The songs stay in your library.
      </ThemedText>
      {status === 'failed' ? (
        <ThemedText
          type="small"
          themeColor="danger"
          accessibilityLiveRegion="polite"
          style={styles.failure}
        >
          Couldn’t delete this playlist. Try again.
        </ThemedText>
      ) : null}
      <View style={styles.buttons}>
        <Button
          label="Cancel"
          size="large"
          isDisabled={isDeleting}
          onPress={onCancel}
          style={styles.button}
        />
        <Button
          testID="confirm-delete-playlist-button"
          label={isDeleting ? 'Deleting…' : 'Delete'}
          variant="danger"
          size="large"
          isBusy={isDeleting}
          onPress={() => void handleDelete()}
          style={styles.button}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  question: {
    alignItems: 'center',
    paddingTop: 4,
  },
  title: {
    marginTop: 18,
    textAlign: 'center',
  },
  message: {
    maxWidth: 320,
    marginTop: 8,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  failure: {
    marginTop: 10,
    textAlign: 'center',
  },
  buttons: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  button: {
    flex: 1,
  },
});
