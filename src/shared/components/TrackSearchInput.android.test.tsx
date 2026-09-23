import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { useEffect } from 'react';
import { View } from 'react-native';

type MockTextFieldProps = {
  readonly children?: ReactNode;
  readonly onFocusChanged?: (focused: boolean) => void;
};

function MockSlot({ children }: { readonly children?: ReactNode }): ReactElement {
  return <>{children}</>;
}

function MockTextField({ onFocusChanged }: MockTextFieldProps): ReactElement {
  useEffect(() => onFocusChanged?.(false), [onFocusChanged]);

  return (
    <input
      data-testid="search-input"
      onBlur={() => onFocusChanged?.(false)}
      onFocus={() => onFocusChanged?.(true)}
    />
  );
}

const TextField = Object.assign(MockTextField, {
  LeadingIcon: MockSlot,
  Placeholder: MockSlot,
  TrailingIcon: MockSlot,
});

mock.module('@expo/material-symbols/close.xml', () => ({ default: 'close' }));
mock.module('@expo/material-symbols/search.xml', () => ({ default: 'search' }));
mock.module('@expo/ui/jetpack-compose', () => ({
  Host: ({ children }: { readonly children?: ReactNode }) => <View>{children}</View>,
  Icon: () => null,
  IconButton: () => null,
  Shape: { Pill: () => ({}) },
  Text: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
  TextField,
}));
mock.module('@expo/ui/jetpack-compose/modifiers', () => ({
  height: () => ({}),
  testID: () => ({}),
  width: () => ({}),
}));

const { TrackSearchInput } = await import('./TrackSearchInput.android');

describe('Android TrackSearchInput', () => {
  it('ignores the initial unfocused event before a real blur', () => {
    // Given a search input whose native focus callback first reports unfocused
    const onBlur = mock(() => {});
    render(
      <TrackSearchInput
        onBlur={onBlur}
        onChangeText={() => {}}
        onClear={() => {}}
        onSubmit={() => {}}
        query=""
        width={200}
      />,
    );

    // When the field gains focus and then loses it
    const input = screen.getByTestId('search-input');
    fireEvent.focus(input);
    fireEvent.blur(input);

    // Then only the real blur is reported
    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});
