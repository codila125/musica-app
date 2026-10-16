import type { TextFieldRef } from '@expo/ui/swift-ui';
import { Button, HStack, Image, TextField } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  buttonStyle,
  frame,
  glassEffect,
  onSubmit as onSubmitModifier,
  padding,
  shapes,
  submitLabel,
  textFieldStyle,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';
import { useRef } from 'react';

import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT, Spacing } from '@/shared/theme';
import { ThemedHost } from './ThemedHost';
import type { TrackSearchInputProps } from './track-search-input.types';

const CLEAR_BUTTON_WIDTH = ControlButtonSize - Spacing.two;
const SEARCH_ICON_WIDTH = ControlButtonSize - Spacing.four;
const SEARCH_HORIZONTAL_PADDING = Spacing.two + Spacing.one;

export function TrackSearchInput({
  width,
  query,
  onChangeText,
  onBlur,
  onSubmit,
  onClear,
}: TrackSearchInputProps): ReactElement {
  const fieldRef = useRef<TextFieldRef>(null);
  const latestQuery = useRef(query);
  const inputWidth =
    width -
    SEARCH_ICON_WIDTH -
    SEARCH_HORIZONTAL_PADDING * 2 -
    (query.length > 0 ? CLEAR_BUTTON_WIDTH : 0);

  const handleTextChange = (value: string): void => {
    latestQuery.current = value;
    onChangeText(value);
  };

  const handleSubmit = (): void => {
    onSubmit(latestQuery.current.trim());
  };

  const handleClear = (): void => {
    void fieldRef.current?.clear();
    latestQuery.current = '';
    onClear();
  };

  const handleFocusChange = (focused: boolean): void => {
    if (!focused) {
      onBlur();
    }
  };

  const containerModifiers = [
    padding({ horizontal: SEARCH_HORIZONTAL_PADDING }),
    frame({ width, height: ControlButtonSize }),
    HAS_NATIVE_GLASS_EFFECT
      ? glassEffect({
          glass: { variant: 'regular', interactive: true },
          shape: 'capsule',
        })
      : background({ type: 'material', material: 'thin' }, shapes.capsule()),
  ];

  return (
    <ThemedHost matchContents style={{ width, height: ControlButtonSize }}>
      <HStack spacing={0} modifiers={containerModifiers}>
        <Image
          modifiers={[frame({ width: SEARCH_ICON_WIDTH, height: ControlButtonSize })]}
          size={18}
          systemName="magnifyingglass"
        />
        <TextField
          autoFocus
          onFocusChange={handleFocusChange}
          onTextChange={handleTextChange}
          placeholder="Search tracks"
          ref={fieldRef}
          testID="search-input"
          modifiers={[
            frame({ width: inputWidth, height: ControlButtonSize }),
            textFieldStyle('plain'),
            submitLabel('search'),
            autocorrectionDisabled(),
            textInputAutocapitalization('never'),
            onSubmitModifier(handleSubmit),
          ]}
        />
        {query.length > 0 ? (
          <Button
            onPress={handleClear}
            testID="clear-search"
            modifiers={[
              frame({ width: CLEAR_BUTTON_WIDTH, height: ControlButtonSize }),
              buttonStyle('plain'),
              accessibilityLabel('Clear search'),
            ]}
          >
            <Image systemName="xmark.circle.fill" size={18} />
          </Button>
        ) : null}
      </HStack>
    </ThemedHost>
  );
}
