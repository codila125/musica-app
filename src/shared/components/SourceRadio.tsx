import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';
import { ThemedText } from './ThemedText';

export type SourceRadioProps = {
  readonly label: string;
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
};

export type SourceRadioSelection = Pick<SourceRadioProps, 'selected' | 'disabled' | 'onPress'>;

export function SourceRadio({
  label,
  selected,
  disabled,
  onPress,
}: SourceRadioProps): ReactElement {
  const theme = useTheme();
  const color = disabled ? theme.textSecondary : theme.text;

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={styles.row}
    >
      <View style={[styles.circle, { borderColor: color }]}>
        {selected ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      </View>
      <ThemedText type="smallBold" themeColor={disabled ? 'textSecondary' : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  circle: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
