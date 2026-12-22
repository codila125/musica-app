import { type ReactElement, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/shared/components/Button';
import { Glyph } from '@/shared/components/Glyph';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { Sheet } from '@/shared/overlays/Sheet';
import { formatSongCount } from '@/shared/utils/format-song-count';

type RemoteServerSheetProps = {
  readonly name: string;
  readonly serverUrl: string;
  readonly trackCount: number;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onDisconnect: () => Promise<void>;
};

/** A connected server: where it is, and the way to disconnect it. */
export function RemoteServerSheet({
  name,
  serverUrl,
  trackCount,
  isOpen,
  onClose,
  onDisconnect,
}: RemoteServerSheetProps): ReactElement {
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const handleDisconnect = async (): Promise<void> => {
    setIsDisconnecting(true);
    setHasFailed(false);
    try {
      await onDisconnect();
    } catch (error: unknown) {
      console.warn(`Failed to disconnect from ${name}`, error);
      setHasFailed(true);
    }
    setIsDisconnecting(false);
  };

  return (
    <Sheet isOpen={isOpen} label={name} onClose={onClose}>
      <View style={styles.heading}>
        <Surface material="raised" style={styles.tile}>
          <Glyph name="dns" size={28} color="selected" />
        </Surface>
        <View style={styles.words}>
          <ThemedText type="sheetTitle" accessibilityRole="header">
            {name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.count}>
            Connected · {formatSongCount(trackCount)}
          </ThemedText>
        </View>
      </View>
      <Surface material="cloth" style={styles.address}>
        <ThemedText themeColor="textSecondary">Server</ThemedText>
        <ThemedText type="name" numberOfLines={1} ellipsizeMode="middle" style={styles.host}>
          {serverUrl.replace(/^https?:\/\//, '')}
        </ThemedText>
      </Surface>
      {hasFailed ? (
        <ThemedText
          type="small"
          themeColor="danger"
          accessibilityRole="alert"
          style={styles.failure}
        >
          Could not disconnect. Try again.
        </ThemedText>
      ) : null}
      <Button
        label={isDisconnecting ? 'Disconnecting…' : 'Disconnect'}
        glyph="link-off"
        variant={isDisconnecting ? 'quiet' : 'dangerQuiet'}
        size="large"
        isBusy={isDisconnecting}
        onPress={() => void handleDisconnect()}
        style={styles.disconnect}
      />
      <Button label="Close" variant="plain" size="large" onPress={onClose} style={styles.close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 18,
  },
  tile: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  words: {
    flex: 1,
  },
  count: {
    fontSize: 14,
  },
  address: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  host: {
    flex: 1,
    textAlign: 'right',
  },
  failure: {
    marginTop: 14,
    textAlign: 'center',
  },
  disconnect: {
    marginTop: 14,
  },
  close: {
    marginTop: 4,
  },
});
