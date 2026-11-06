import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { View } from 'react-native';
import { COMPOSE_STUBS } from '@/lib/jetpack-compose.test-support';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

type MockTextFieldProps = {
  readonly children?: ReactNode;
  readonly keyboardActions?: { readonly onSearch?: (value: string) => void };
  readonly onFocusChanged?: (focused: boolean) => void;
  readonly onValueChange?: (value: string) => void;
  readonly modifiers?: readonly Readonly<Record<string, unknown>>[];
};

let textFieldModifiers: readonly Readonly<Record<string, unknown>>[] = [];

function MockSlot({ children }: { readonly children?: ReactNode }): ReactElement {
  return <>{children}</>;
}

const MockTextField = forwardRef<{ clear: () => void }, MockTextFieldProps>(function MockTextField(
  { children, keyboardActions, onFocusChanged, onValueChange, modifiers },
  ref,
) {
  textFieldModifiers = modifiers ?? [];
  const [value, setValue] = useState('');
  useImperativeHandle(ref, () => ({ clear: () => setValue('') }), []);
  useEffect(() => onFocusChanged?.(false), [onFocusChanged]);

  return (
    <>
      <input
        data-testid="search-input"
        value={value}
        onBlur={() => onFocusChanged?.(false)}
        onChange={(event) => {
          setValue(event.currentTarget.value);
          onValueChange?.(event.currentTarget.value);
        }}
        onFocus={() => onFocusChanged?.(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') keyboardActions?.onSearch?.(value);
        }}
      />
      {children}
    </>
  );
});

type MockIconButtonProps = {
  readonly children?: ReactNode;
  readonly modifiers?: readonly { readonly testID?: string }[];
  readonly onClick?: () => void;
};

function MockIconButton({ children, modifiers, onClick }: MockIconButtonProps): ReactElement {
  const testId = modifiers?.find((modifier) => modifier.testID)?.testID;
  return (
    <button type="button" data-testid={testId} onClick={onClick}>
      {children}
    </button>
  );
}

let searchButtonModifiers: readonly unknown[] = [];

type MockFloatingActionButtonProps = {
  readonly children?: ReactNode;
  readonly modifiers?: readonly unknown[];
  readonly onClick?: () => void;
};

function MockFloatingActionButton({
  children,
  modifiers,
  onClick,
}: MockFloatingActionButtonProps): ReactElement {
  searchButtonModifiers = modifiers ?? [];
  return (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  );
}

const ExtendedFloatingActionButton = Object.assign(MockFloatingActionButton, {
  Icon: MockSlot,
  Text: MockSlot,
});

const TextField = Object.assign(MockTextField, {
  LeadingIcon: MockSlot,
  Placeholder: MockSlot,
  TrailingIcon: MockSlot,
});

await mockModuleForFile('@expo/material-symbols/close.xml', () => ({ default: 'close' }));
await mockModuleForFile('@expo/material-symbols/search.xml', () => ({ default: 'search' }));
// The real module cannot load under Bun, so there is nothing to restore after this file.
mock.module('@expo/ui/jetpack-compose', () => ({
  ...COMPOSE_STUBS,
  ExtendedFloatingActionButton,
  Host: ({ children }: { readonly children?: ReactNode }) => <View>{children}</View>,
  Icon: () => null,
  IconButton: MockIconButton,
  Shape: { Pill: () => ({}) },
  Text: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
  TextField,
}));
await mockModuleForFile('@expo/ui/jetpack-compose/modifiers', () => ({
  clip: (shape: unknown) => ({ kind: 'clip', shape }),
  height: () => ({ kind: 'height' }),
  size: (width: number, height: number) => ({ kind: 'size', width, height }),
  Shapes: { Material: { Pill: { type: 'material', name: 'pill' } } },
  testID: (value: string) => ({ testID: value }),
  width: () => ({ kind: 'width' }),
}));

const { TrackSearchInput } = await import('./TrackSearchInput.android');
const { SearchButton } = await import('./SearchButton.android');

describe('Android TrackSearchInput', () => {
  it('sizes the field without the width modifier that crashes natively', () => {
    // Given an expanded Android search field
    render(
      <TrackSearchInput
        onBlur={() => {}}
        onChangeText={() => {}}
        onClear={() => {}}
        onSubmit={() => {}}
        query=""
        width={235}
      />,
    );

    // When its Compose modifiers are inspected
    const kinds = textFieldModifiers.map((modifier) => modifier.kind);

    // Then it is sized with size(), never width()
    expect(textFieldModifiers).toContainEqual({ kind: 'size', width: 235, height: 56 });
    expect(kinds).not.toContain('width');
  });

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

  it('forwards changed text and submits a trimmed search query', () => {
    // Given an Android search input with change and submit handlers
    let changedQuery = '';
    let submittedQuery = '';
    render(
      <TrackSearchInput
        onBlur={() => {}}
        onChangeText={(query) => {
          changedQuery = query;
        }}
        onClear={() => {}}
        onSubmit={(query) => {
          submittedQuery = query;
        }}
        query=""
        width={200}
      />,
    );
    const input = screen.getByTestId('search-input');

    // When the user enters and submits a query with surrounding spaces
    fireEvent.change(input, { target: { value: '  night drive  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    // Then changes are forwarded and the submitted query is trimmed
    expect(changedQuery).toBe('  night drive  ');
    expect(submittedQuery).toBe('night drive');
  });

  it('clears the field and notifies its owner when Clear is pressed', () => {
    // Given an Android search input with a query and a trailing clear action
    let cleared = false;
    render(
      <TrackSearchInput
        onBlur={() => {}}
        onChangeText={() => {}}
        onClear={() => {
          cleared = true;
        }}
        onSubmit={() => {}}
        query="night"
        width={200}
      />,
    );
    const input = screen.getByTestId('search-input');
    fireEvent.change(input, { target: { value: 'night' } });

    // When the clear action is pressed
    fireEvent.click(screen.getByTestId('clear-search'));

    // Then the native field is cleared and its owner is notified
    expect((input as HTMLInputElement).value).toBe('');
    expect(cleared).toBe(true);
  });
});

describe('Android SearchButton', () => {
  it('uses the native floating action button capsule shape', () => {
    // Given the Android search button
    render(<SearchButton onPress={() => {}} />);

    // When the button is rendered

    // Then it keeps only its test identifier and uses the native button shape
    expect(searchButtonModifiers).toEqual([{ testID: 'search-button' }]);
  });
});
