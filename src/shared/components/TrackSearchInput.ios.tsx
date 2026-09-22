import { Button, HStack, Host, Image, TextField } from '@expo/ui/swift-ui';
import type { TextFieldRef } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  buttonStyle,
  frame,
  glassEffect,
  onSubmit as onSubmitModifier,
  shapes,
  submitLabel,
  textFieldStyle,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';
import { useRef } from 'react';

import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT, Spacing } from '@/shared/theme';

import type { TrackSearchInputProps } from './track-search-input.types';

const CLEAR_BUTTON_WIDTH = ControlButtonSize - Spacing.two;
const SEARCH_ICON_WIDTH = ControlButtonSize - Spacing.four;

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
    width - SEARCH_ICON_WIDTH - (query.length > 0 ? CLEAR_BUTTON_WIDTH : 0);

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

  const containerModifiers = HAS_NATIVE_GLASS_EFFECT
    ? [
        frame({ width, height: ControlButtonSize }),
        glassEffect({
          glass: { variant: 'regular', interactive: true },
          shape: 'capsule',
        }),
      ]
    : [
        frame({ width, height: ControlButtonSize }),
        background({ type: 'material', material: 'thin' }, shapes.capsule()),
      ];

  return (
    <Host matchContents style={{ width, height: ControlButtonSize }}>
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
    </Host>
  );
}
