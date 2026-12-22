import { type ReactElement, type Ref, useState } from 'react';
import { StyleSheet, type TextInputInstance, type TextInputProps, View } from 'react-native';
import { PressScale } from '@/shared/motion/PressScale';
import { Glyph } from './Glyph';
import { TAP_SIZE } from './IconButton';
import { Surface } from './Surface';
import { ThemedText } from './ThemedText';
import { ThemedTextInput } from './ThemedTextInput';

type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholder'> & {
  readonly label: string;
  /** Hides what is typed and offers a button that shows it. */
  readonly isPassword?: boolean;
  readonly ref?: Ref<TextInputInstance>;
};

/** A labelled field whose outline turns to sunlight while typing. */
export function TextField({
  label,
  isPassword = false,
  onFocus,
  onBlur,
  ...input
}: TextFieldProps): ReactElement {
  const [isFocused, setIsFocused] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  return (
    <Surface material={isFocused ? 'sun' : 'outline'} style={styles.outline}>
      <Surface material="cloth" style={styles.field}>
        <View style={styles.words}>
          <ThemedText type="caption" themeColor="textSecondary">
            {label}
          </ThemedText>
          <ThemedTextInput
            accessibilityLabel={label}
            secureTextEntry={isPassword && !isRevealed}
            onFocus={(event) => {
              setIsFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setIsFocused(false);
              onBlur?.(event);
            }}
            style={styles.input}
            {...input}
          />
        </View>
        {isPassword ? (
          <PressScale
            accessibilityLabel={isRevealed ? 'Hide password' : 'Show password'}
            onPress={() => setIsRevealed((isShown) => !isShown)}
          >
            <View style={styles.reveal}>
              <Glyph name={isRevealed ? 'visibility-off' : 'visibility'} color="textSecondary" />
            </View>
          </PressScale>
        ) : null}
      </Surface>
    </Surface>
  );
}

const OUTLINE_WIDTH = 2;
const RADIUS = 16;

const styles = StyleSheet.create({
  outline: {
    height: 58,
    padding: OUTLINE_WIDTH,
    borderRadius: RADIUS,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: RADIUS,
    paddingRight: 6,
    borderRadius: RADIUS - OUTLINE_WIDTH,
  },
  words: {
    flex: 1,
  },
  input: {
    height: 24,
    padding: 0,
    fontSize: 16,
    fontWeight: 500,
  },
  reveal: {
    width: TAP_SIZE,
    height: TAP_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
