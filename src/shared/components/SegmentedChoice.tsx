import { type ReactElement, useEffect, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import type { MaterialName } from '@/shared/materials/materials';
import { OVERSHOOT } from '@/shared/motion/motion';
import { PressScale } from '@/shared/motion/PressScale';

import { Surface } from './Surface';
import { ThemedText } from './ThemedText';

type Segment<Value extends string | number> = { readonly value: Value; readonly label: string };

type SegmentedChoiceProps<Value extends string | number> = {
  readonly segments: readonly Segment<Value>[];
  /** `null` when none of these is chosen. */
  readonly selection: Value | null;
  readonly onSelect: (value: Value) => void;
  /** Said by screen readers for the whole group. */
  readonly label: string;
  /** Use the page's own material when the choice sits on a card. */
  readonly material?: MaterialName;
  readonly style?: StyleProp<ViewStyle>;
};

const PADDING = 4;

export function SegmentedChoice<Value extends string | number>({
  segments,
  selection,
  onSelect,
  label,
  material = 'cloth',
  style,
}: SegmentedChoiceProps<Value>): ReactElement {
  const [width, setWidth] = useState(0);
  const selectedIndex = segments.findIndex(({ value }) => value === selection);
  const segmentWidth = (width - PADDING * 2) / segments.length;
  const position = useSharedValue(Math.max(selectedIndex, 0));

  useEffect(() => {
    if (selectedIndex >= 0) position.set(withSpring(selectedIndex, OVERSHOOT));
  }, [position, selectedIndex]);

  const sliding = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * segmentWidth }],
  }));

  return (
    <Surface
      material={material}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.group, style]}
    >
      {selectedIndex >= 0 && width > 0 ? (
        <Animated.View style={[styles.highlight, { width: segmentWidth }, sliding]}>
          <Surface material="primary" style={styles.highlightFill} />
        </Animated.View>
      ) : null}
      {segments.map(({ value, label: segmentLabel }) => {
        const isSelected = value === selection;
        return (
          <PressScale
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={segmentLabel}
            aria-checked={isSelected}
            onPress={() => onSelect(value)}
            style={styles.segment}
          >
            <View style={styles.segmentContent}>
              <ThemedText
                type="smallBold"
                themeColor={isSelected ? 'onAccent' : 'textSecondary'}
                numberOfLines={1}
              >
                {segmentLabel}
              </ThemedText>
            </View>
          </PressScale>
        );
      })}
    </Surface>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    height: 44,
    borderRadius: 14,
    padding: PADDING,
  },
  highlight: {
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
  },
  highlightFill: {
    flex: 1,
    borderRadius: 11,
  },
  segment: {
    flex: 1,
  },
  segmentContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
