import type { ReactElement, ReactNode } from 'react';

type SlotProps = { readonly children?: ReactNode };

function Slot({ children }: SlotProps): ReactElement {
  return <>{children}</>;
}

function MenuStub({ children }: SlotProps): ReactElement {
  return <>{children}</>;
}

function MenuItemStub({ children }: SlotProps): ReactElement {
  return <>{children}</>;
}

function FloatingButtonStub({ children }: SlotProps): ReactElement {
  return <>{children}</>;
}

function TextFieldStub({ children }: SlotProps): ReactElement {
  return <>{children}</>;
}

function Inert(): null {
  return null;
}

/**
 * Inert stand-ins for every Compose export the Android components import. Bun swaps a mocked
 * module's exports in place for files that already imported it, so each Android test's mock
 * must cover them all; spread these under the file's own mocks.
 */
export const COMPOSE_STUBS: Readonly<Record<string, unknown>> = {
  DropdownMenu: Object.assign(MenuStub, { Trigger: Slot, Items: Slot }),
  DropdownMenuItem: Object.assign(MenuItemStub, { Text: Slot, TrailingIcon: Slot }),
  ExtendedFloatingActionButton: Object.assign(FloatingButtonStub, { Icon: Slot, Text: Slot }),
  FilledIconButton: Slot,
  HorizontalDivider: Inert,
  Host: Slot,
  Icon: Inert,
  IconButton: Slot,
  Shape: { Pill: () => ({}) },
  Slider: Inert,
  Text: Slot,
  TextField: Object.assign(TextFieldStub, {
    LeadingIcon: Slot,
    Placeholder: Slot,
    TrailingIcon: Slot,
  }),
};
