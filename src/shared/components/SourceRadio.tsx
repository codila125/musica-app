import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressScale } from '@/shared/motion/PressScale';

import { Glyph } from './Glyph';
import { TAP_SIZE } from './IconButton';
import { Surface } from './Surface';
import { ThemedText } from './ThemedText';

export type SourceRadioSelection = {
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
};

type SourceRadioProps = SourceRadioSelection & {
  /** The source, for screen readers; the row beside it shows the same name. */
  readonly label: string;
};

/** The end of a music source's row: a check mark on the one in use, a way to switch on the others. */
export function SourceRadio({
  label,
  selected,
  disabled,
  onPress,
}: SourceRadioProps): ReactElement {
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
    >
      <View style={styles.tapArea}>
        {selected ? (
          <Glyph name="check" color="selected" />
        ) : (
          <Surface material="raised" style={styles.pill}>
            <ThemedText type="smallBold">Use</ThemedText>
          </Surface>
        )}
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  tapArea: {
    minWidth: TAP_SIZE,
    height: TAP_SIZE,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pill: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
  },
});
