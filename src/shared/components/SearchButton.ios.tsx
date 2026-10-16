import { Button, HStack, Image, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';

import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT } from '@/shared/theme';

import type { SearchButtonProps } from './search-button.types';
import { ThemedHost } from './ThemedHost';

const BUTTON_STYLE = HAS_NATIVE_GLASS_EFFECT ? 'glass' : 'bordered';
const SEARCH_BUTTON_WIDTH = 116;

export function SearchButton({ onPress, style }: SearchButtonProps): ReactElement {
  return (
    <ThemedHost
      matchContents
      style={[style, { width: SEARCH_BUTTON_WIDTH, height: ControlButtonSize }]}
    >
      <Button
        onPress={onPress}
        testID="search-button"
        modifiers={[
          buttonStyle(BUTTON_STYLE),
          buttonBorderShape('capsule'),
          frame({ width: SEARCH_BUTTON_WIDTH, height: ControlButtonSize }),
          accessibilityLabel('Search tracks'),
        ]}
      >
        <HStack spacing={6}>
          <Image systemName="magnifyingglass" size={20} testID="search-icon" />
          <Text>Search</Text>
        </HStack>
      </Button>
    </ThemedHost>
  );
}
