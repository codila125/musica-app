import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { useApplySavedUsageSharing } from '@/features/settings/hooks/use-apply-saved-usage-sharing';
import { Button } from '@/shared/components/Button';
import { Glyph } from '@/shared/components/Glyph';
import { ThemedText } from '@/shared/components/ThemedText';
import type { GlyphName } from '@/shared/materials/glyph-names';
import { Sheet } from '@/shared/overlays/Sheet';

const TITLE = 'Help improve Musica?';
const STAYS_OPEN = (): void => undefined;

/** Asks once whether to share usage and crash data. It has to be answered. One per app, in the shell. */
export function UsageConsent(): ReactElement {
  const { isAsking, answer } = useApplySavedUsageSharing();
  return (
    <Sheet isOpen={isAsking} isDismissible={false} label={TITLE} onClose={STAYS_OPEN}>
      <ThemedText type="songTitle" accessibilityRole="header">
        {TITLE}
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.message}>
        Share anonymous crash reports and load times with the developer through Expo.
      </ThemedText>
      <Point glyph="check" text="Crash reports and launch times" />
      <Point glyph="close" text="Never your music, server or logins" />
      <View style={styles.answers}>
        <Button
          label="Don’t share"
          size="large"
          onPress={() => answer('declined')}
          style={styles.answer}
        />
        <Button
          label="Share"
          variant="primary"
          size="large"
          onPress={() => answer('shared')}
          style={styles.answer}
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
        You can change this any time in Settings.
      </ThemedText>
    </Sheet>
  );
}

type PointProps = { readonly glyph: GlyphName; readonly text: string };

function Point({ glyph, text }: PointProps): ReactElement {
  return (
    <View style={styles.point}>
      <Glyph name={glyph} color="textSecondary" />
      <ThemedText type="name" style={styles.pointText}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  message: {
    marginTop: 8,
    marginBottom: 14,
  },
  point: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  pointText: {
    flex: 1,
  },
  answers: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  answer: {
    flex: 1,
  },
  note: {
    marginTop: 12,
  },
});
