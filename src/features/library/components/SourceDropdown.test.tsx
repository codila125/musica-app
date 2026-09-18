import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { SourceDropdown } from './SourceDropdown';

const originalMeasurement = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'measureInWindow',
);

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'measureInWindow', {
    configurable: true,
    writable: true,
    value: (callback: (x: number, y: number, width: number, height: number) => void): void => {
      callback(10, 20, 100, 40);
    },
  });
});

afterEach(() => {
  if (originalMeasurement === undefined) {
    Reflect.deleteProperty(HTMLElement.prototype, 'measureInWindow');
    return;
  }
  Object.defineProperty(HTMLElement.prototype, 'measureInWindow', originalMeasurement);
});

describe('SourceDropdown', () => {
  it('opens the menu and selects another source', async () => {
    // Given a source dropdown with two available sources
    let selectedSource = 'local';
    render(
      <SourceDropdown
        activeSource="local"
        available={['local', 'jellyfin']}
        onSelect={(source) => {
          selectedSource = source;
        }}
      />,
    );

    // When the trigger opens the menu and another source is selected
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByText('Jellyfin')).toBeTruthy());
    fireEvent.click(screen.getByText('Jellyfin'));

    // Then the selected source is reported and the menu closes
    expect(selectedSource).toBe('jellyfin');
    expect(screen.queryAllByText('Jellyfin')).toHaveLength(0);
  });
});
