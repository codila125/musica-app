import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressScale } from '@/shared/motion/PressScale';
import { PAGE_MARGIN } from '@/shared/theme';

import { Glyph } from './Glyph';
import { IconButton } from './IconButton';
import { Surface } from './Surface';
import { ThemedText } from './ThemedText';
import { ThemedTextInput } from './ThemedTextInput';

type SearchFieldProps = {
  readonly query: string;
  readonly onChangeQuery: (query: string) => void;
  /** Runs when the search key on the keyboard is pressed. */
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
  readonly placeholder: string;
};

/** The search bar that takes a page header's place while searching. */
export function SearchField({
  query,
  onChangeQuery,
  onSubmit,
  onCancel,
  placeholder,
}: SearchFieldProps): ReactElement {
  return (
    <View style={styles.row}>
      <Surface material="surface" style={styles.pill}>
        <Glyph name="search" size={22} color="textSecondary" />
        <ThemedTextInput
          autoFocus
          autoCorrect={false}
          accessibilityLabel={placeholder}
          placeholder={placeholder}
          returnKeyType="search"
          value={query}
          onChangeText={onChangeQuery}
          onSubmitEditing={onSubmit}
          style={styles.input}
        />
        {query.length > 0 ? (
          <IconButton
            glyph="close"
            glyphSize={21}
            color="textSecondary"
            label="Clear search"
            onPress={() => onChangeQuery('')}
          />
        ) : null}
      </Surface>
      <PressScale accessibilityLabel="Cancel" hitSlop={12} onPress={onCancel}>
        <ThemedText type="name" themeColor="selected">
          Cancel
        </ThemedText>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: PAGE_MARGIN,
  },
  pill: {
    flex: 1,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 3,
    borderRadius: 25,
  },
  input: {
    flex: 1,
    height: 50,
    padding: 0,
    fontSize: 16,
    fontWeight: 500,
  },
});
