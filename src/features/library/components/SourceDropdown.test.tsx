import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { SourceDropdown } from './SourceDropdown';

describe('SourceDropdown', () => {
  it('exposes a native source selector', () => {
    // Given a source dropdown
    render(<SourceDropdown activeSource="local" available={['local']} onSelect={() => {}} />);

    // When the native selector renders

    // Then it has a stable identifier for automation
    expect(screen.getByTestId('source-dropdown')).toBeTruthy();
  });

  it('reports the selected source', () => {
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

    // When another source is selected from the native menu
    fireEvent.click(screen.getByText('Jellyfin'));

    // Then the selected source is reported
    expect(selectedSource).toBe('jellyfin');
  });
});
