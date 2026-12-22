import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/shared/components/Button';
import { Eclipse } from '@/shared/components/Eclipse';
import { ThemedText } from '@/shared/components/ThemedText';
import { Sheet } from '@/shared/overlays/Sheet';

const TITLE = 'Musica can’t see your music';

type AudioAccessSheetProps = {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onOpenSettings: () => void;
};

/** Explains how to turn audio access back on after the phone refused it. */
export function AudioAccessSheet({
  isOpen,
  onClose,
  onOpenSettings,
}: AudioAccessSheetProps): ReactElement {
  return (
    <Sheet isOpen={isOpen} label={TITLE} onClose={onClose}>
      <View style={styles.message}>
        <Eclipse size={88} glyph="lock" />
        <ThemedText type="songTitle" accessibilityRole="header" style={styles.title}>
          {TITLE}
        </ThemedText>
        <ThemedText type="lead" themeColor="textSecondary" style={styles.text}>
          Audio access is off. Turn it on in your phone’s settings to play songs stored here.
        </ThemedText>
      </View>
      <Button label="Open phone settings" variant="primary" size="large" onPress={onOpenSettings} />
      <Button label="Not now" variant="plain" size="large" onPress={onClose} style={styles.close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  message: {
    alignItems: 'center',
    paddingTop: 4,
    marginBottom: 20,
  },
  title: {
    marginTop: 18,
    textAlign: 'center',
  },
  text: {
    maxWidth: 330,
    marginTop: 8,
    fontSize: 16,
    textAlign: 'center',
  },
  close: {
    marginTop: 4,
  },
});
