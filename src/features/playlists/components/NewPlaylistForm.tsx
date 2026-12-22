import { type ReactElement, useEffect, useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { Button } from '@/shared/components/Button';
import { TextField } from '@/shared/components/TextField';
import { ThemedText } from '@/shared/components/ThemedText';

/** Android ignores a request for the keyboard while a sheet's window is still opening. */
const KEYBOARD_DELAY_MS = 400;

type NewPlaylistFormProps = {
  /** Resolves to whether the playlist was made. */
  readonly onCreate: (name: string) => Promise<boolean>;
  readonly onCreated: () => void;
  readonly onCancel: () => void;
};

/** What a sheet shows for naming a new playlist. */
export function NewPlaylistForm({
  onCreate,
  onCreated,
  onCancel,
}: NewPlaylistFormProps): ReactElement {
  const [name, setName] = useState('');
  const [status, setStatus] = useState<'editing' | 'creating' | 'failed'>('editing');
  const nameField = useRef<TextInputInstance>(null);
  const trimmedName = name.trim();
  const isCreating = status === 'creating';

  useEffect(() => {
    const opening = setTimeout(() => nameField.current?.focus(), KEYBOARD_DELAY_MS);
    return () => clearTimeout(opening);
  }, []);

  const handleCreate = async (): Promise<void> => {
    if (trimmedName.length === 0 || isCreating) return;
    setStatus('creating');
    if (await onCreate(trimmedName)) onCreated();
    else setStatus('failed');
  };

  return (
    <View>
      <ThemedText type="sheetTitle" accessibilityRole="header" style={styles.title}>
        New playlist
      </ThemedText>
      <TextField
        ref={nameField}
        label="Name"
        value={name}
        returnKeyType="done"
        onChangeText={(text) => {
          setName(text);
          setStatus('editing');
        }}
        onSubmitEditing={() => void handleCreate()}
      />
      {status === 'failed' ? (
        <ThemedText
          type="small"
          themeColor="danger"
          accessibilityLiveRegion="polite"
          style={styles.failure}
        >
          Couldn’t create this playlist. Try again.
        </ThemedText>
      ) : null}
      <View style={styles.buttons}>
        <Button
          label="Cancel"
          size="large"
          isDisabled={isCreating}
          onPress={onCancel}
          style={styles.button}
        />
        <Button
          label="Create"
          variant="primary"
          size="large"
          isBusy={isCreating}
          isDisabled={trimmedName.length === 0}
          onPress={() => void handleCreate()}
          style={styles.button}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: 16,
  },
  failure: {
    marginTop: 8,
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  button: {
    flex: 1,
  },
});
