import closeIcon from '@expo/material-symbols/close.xml';
import searchIcon from '@expo/material-symbols/search.xml';
import type { TextFieldRef } from '@expo/ui/jetpack-compose';
import { Icon, IconButton, Shape, Text, TextField } from '@expo/ui/jetpack-compose';
import { size, testID } from '@expo/ui/jetpack-compose/modifiers';
import type { ReactElement } from 'react';
import { useRef } from 'react';

import { ControlButtonSize } from '@/shared/theme';
import { ThemedHost } from './ThemedHost';
import type { TrackSearchInputProps } from './track-search-input.types';

export function TrackSearchInput({
  width,
  query,
  onChangeText,
  onBlur,
  onSubmit,
  onClear,
}: TrackSearchInputProps): ReactElement {
  const fieldRef = useRef<TextFieldRef>(null);
  const hasBeenFocused = useRef(false);

  const handleClear = (): void => {
    void fieldRef.current?.clear();
    onClear();
  };

  const handleFocusChanged = (focused: boolean): void => {
    if (focused) {
      hasBeenFocused.current = true;
      return;
    }

    if (hasBeenFocused.current) onBlur();
  };

  return (
    <ThemedHost matchContents style={{ width, height: ControlButtonSize }}>
      <TextField
        autoFocus
        keyboardActions={{ onSearch: (value) => onSubmit(value.trim()) }}
        keyboardOptions={{
          autoCorrectEnabled: false,
          capitalization: 'none',
          imeAction: 'search',
        }}
        onValueChange={onChangeText}
        onFocusChanged={handleFocusChanged}
        ref={fieldRef}
        shape={Shape.Pill({})}
        singleLine
        // size(), not width(): width() takes Either<Int, IntrinsicSize> natively,
        // which rejects every JS number and crashes the app.
        modifiers={[size(width, ControlButtonSize), testID('search-input')]}
      >
        <TextField.LeadingIcon>
          <Icon source={searchIcon} size={20} contentDescription="Search tracks" />
        </TextField.LeadingIcon>
        <TextField.Placeholder>
          <Text>Search tracks</Text>
        </TextField.Placeholder>
        {query.length > 0 ? (
          <TextField.TrailingIcon>
            <IconButton onClick={handleClear} modifiers={[testID('clear-search')]}>
              <Icon source={closeIcon} size={20} contentDescription="Clear search" />
            </IconButton>
          </TextField.TrailingIcon>
        ) : null}
      </TextField>
    </ThemedHost>
  );
}
