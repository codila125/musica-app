import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Glyph } from '@/shared/components/Glyph';
import { Spinner } from '@/shared/components/Spinner';
import { ThemedText } from '@/shared/components/ThemedText';
import type { GlyphName } from '@/shared/materials/glyph-names';
import { PressScale } from '@/shared/motion/PressScale';
import { Rise } from '@/shared/motion/Rise';

const STAGGER_MS = 50;
const FIRST_DELAY_MS = 80;

type SheetActionProps = {
  readonly glyph: GlyphName;
  readonly label: string;
  readonly onPress: () => void;
  /** Its place in the menu; each action arrives just after the one above. */
  readonly order: number;
  readonly isSelected?: boolean;
  readonly isDestructive?: boolean;
  readonly isBusy?: boolean;
  readonly isDisabled?: boolean;
};

/** One row of a menu sheet. */
export function SheetAction({
  glyph,
  label,
  onPress,
  order,
  isSelected = false,
  isDestructive = false,
  isBusy = false,
  isDisabled = false,
}: SheetActionProps): ReactElement {
  const color = isDestructive ? 'danger' : isSelected ? 'selected' : 'text';
  const isInactive = isBusy || isDisabled;
  return (
    <Rise delay={FIRST_DELAY_MS + order * STAGGER_MS}>
      <PressScale
        accessibilityLabel={label}
        aria-selected={isSelected}
        accessibilityState={{ disabled: isInactive, busy: isBusy }}
        disabled={isInactive}
        onPress={onPress}
      >
        <View style={styles.row}>
          {isBusy ? (
            <Spinner />
          ) : (
            <Glyph name={glyph} color={color === 'text' ? 'textSecondary' : color} />
          )}
          <ThemedText type="name" themeColor={color} style={styles.label}>
            {label}
          </ThemedText>
          {isSelected ? <Glyph name="check" color="selected" /> : null}
        </View>
      </PressScale>
    </Rise>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  label: {
    flex: 1,
  },
});
