import { Children, Fragment, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { GlyphName } from '@/shared/materials/glyph-names';
import { PressScale } from '@/shared/motion/PressScale';

import { Divider } from './Divider';
import { Glyph } from './Glyph';
import { Surface } from './Surface';
import { ThemedText } from './ThemedText';

type SettingsCardProps = {
  /** Small heading above the card. */
  readonly label: string;
  /** Rows; a thin strip of material is drawn between them. */
  readonly children: ReactNode;
};

export function SettingsCard({ label, children }: SettingsCardProps): ReactElement {
  return (
    <View>
      <ThemedText
        type="smallBold"
        themeColor="textSecondary"
        accessibilityRole="header"
        style={styles.label}
      >
        {label}
      </ThemedText>
      <Surface material="surface" style={styles.card}>
        {Children.toArray(children).map((row, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows never change order
          <Fragment key={index}>
            {index > 0 ? <Divider /> : null}
            {row}
          </Fragment>
        ))}
      </Surface>
    </View>
  );
}

type SettingsRowProps = {
  readonly title: string;
  readonly detail?: string;
  readonly glyph?: GlyphName;
  readonly isSelected?: boolean;
  /** Opens more about the row; the control at its end keeps its own press. */
  readonly onPress?: () => void;
  /** The switch, button or mark at the end of the row. */
  readonly children?: ReactNode;
};

export function SettingsRow({
  title,
  detail,
  glyph,
  isSelected = false,
  onPress,
  children,
}: SettingsRowProps): ReactElement {
  const about = (
    <>
      {glyph ? <Glyph name={glyph} color={isSelected ? 'selected' : 'textSecondary'} /> : null}
      <View style={styles.words}>
        <ThemedText type="name">{title}</ThemedText>
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        ) : null}
      </View>
    </>
  );
  return (
    <View style={styles.row}>
      {onPress ? (
        <PressScale onPress={onPress} style={styles.about}>
          {about}
        </PressScale>
      ) : (
        about
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: 10,
  },
  card: {
    paddingVertical: 4,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  row: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 11,
  },
  about: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  words: {
    flex: 1,
    gap: 1,
  },
});
