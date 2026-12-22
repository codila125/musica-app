import { type ReactElement, useRef } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import { Picture } from '@/shared/components/Picture';
import { RecordHorizon } from '@/shared/components/RecordHorizon';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { MATERIALS } from '@/shared/materials/materials';
import { PressScale } from '@/shared/motion/PressScale';
import { PALETTES, type PaletteName } from '@/shared/palettes';

const PREVIEW_HEIGHT = 104;
const PREVIEW_RADIUS = 18;
/** Where the little record's rim peaks inside the preview. */
const RIM_TOP = 53;
const SUN_SIZE = 34;
/** The little record is wider than its frame, so its rim runs out of both sides. */
const RECORD_WIDTH_RATIO = 1.4;
const RING_WIDTH = 2.5;
const RING_OUTSET = 5;

type ThemeSwatchProps = {
  readonly paletteName: PaletteName;
  /** Width of the preview; 0 until the card has been measured. */
  readonly width: number;
  readonly isSelected: boolean;
  /** Told where the middle of the swatch is in the window. */
  readonly onSelect: (centre: { readonly x: number; readonly y: number }) => void;
};

/** A small picture of a theme, always in that theme's own materials. */
export function ThemeSwatch({
  paletteName,
  width,
  isSelected,
  onSelect,
}: ThemeSwatchProps): ReactElement {
  const preview = useRef<ViewInstance>(null);
  const { label, colors } = PALETTES[paletteName];
  const recordWidth = width * RECORD_WIDTH_RATIO;

  const handlePress = (): void => {
    const frame = preview.current?.getBoundingClientRect();
    onSelect({
      x: frame ? frame.x + frame.width / 2 : 0,
      y: frame ? frame.y + frame.height / 2 : 0,
    });
  };

  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={isSelected}
      onPress={handlePress}
      style={styles.swatch}
    >
      <View>
        {isSelected ? (
          <Surface material="sun" style={styles.ring}>
            <Surface material="surface" style={styles.ringGap} />
          </Surface>
        ) : null}
        <View ref={preview} style={[styles.preview, { backgroundColor: colors.background }]}>
          <Picture
            source={MATERIALS[paletteName].sunSmall}
            contentFit="cover"
            style={[styles.sun, { left: (width - SUN_SIZE) / 2 }]}
          />
          <View style={[styles.record, { left: (width - recordWidth) / 2, width: recordWidth }]}>
            <RecordHorizon
              width={recordWidth}
              top={0}
              height={PREVIEW_HEIGHT - RIM_TOP}
              themeName={paletteName}
            />
          </View>
        </View>
      </View>
      <ThemedText
        type="small"
        themeColor={isSelected ? 'selected' : 'textSecondary'}
        style={styles.label}
      >
        {label}
      </ThemedText>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  swatch: {
    flex: 1,
    gap: 7,
  },
  preview: {
    height: PREVIEW_HEIGHT,
    borderRadius: PREVIEW_RADIUS,
    overflow: 'hidden',
  },
  ring: {
    position: 'absolute',
    top: -RING_OUTSET,
    right: -RING_OUTSET,
    bottom: -RING_OUTSET,
    left: -RING_OUTSET,
    padding: RING_WIDTH,
    borderRadius: PREVIEW_RADIUS + RING_OUTSET,
  },
  ringGap: {
    flex: 1,
    borderRadius: PREVIEW_RADIUS + RING_OUTSET - RING_WIDTH,
  },
  sun: {
    position: 'absolute',
    top: RIM_TOP - SUN_SIZE / 2 - 1,
    width: SUN_SIZE,
    height: SUN_SIZE,
    borderRadius: SUN_SIZE / 2,
  },
  record: {
    position: 'absolute',
    top: RIM_TOP,
    height: PREVIEW_HEIGHT - RIM_TOP,
  },
  label: {
    textAlign: 'center',
    fontWeight: 600,
  },
});
