import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { SourceRadio } from './SourceRadio';

describe('SourceRadio', () => {
  it('selects an enabled source when pressed', () => {
    // Given an enabled source radio
    let pressCount = 0;
    render(
      <SourceRadio
        label="Jellyfin"
        selected={false}
        disabled={false}
        onPress={() => {
          pressCount += 1;
        }}
      />,
    );

    // When the source radio is pressed
    fireEvent.click(screen.getByRole('radio'));

    // Then the source selection handler runs
    expect(pressCount).toBe(1);
  });

  it('exposes the selected state to accessibility tools', () => {
    // Given the active source radio
    render(
      <SourceRadio label="Local" selected disabled={false} onPress={() => {}} />,
    );

    // When the source radio renders
    const radio = screen.getByRole('radio');

    // Then it is marked as selected
    expect(radio.getAttribute('aria-checked')).toBe('true');
  });

  it('does not select a disabled source when pressed', () => {
    // Given a disconnected source radio
    let pressCount = 0;
    render(
      <SourceRadio
        label="Subsonic"
        selected={false}
        disabled
        onPress={() => {
          pressCount += 1;
        }}
      />,
    );

    // When the disabled source radio is pressed
    fireEvent.click(screen.getByRole('radio'));

    // Then the source selection handler does not run
    expect(pressCount).toBe(0);
  });
});
