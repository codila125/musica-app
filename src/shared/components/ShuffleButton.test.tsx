import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { ShuffleButton } from './ShuffleButton';

describe('ShuffleButton', () => {
  it('calls the handler when pressed', () => {
    // Given a shuffle button with a press handler
    let pressCount = 0;
    render(<ShuffleButton isLoading={false} onPress={() => (pressCount += 1)} />);

    // When the button is pressed
    fireEvent.click(screen.getByLabelText('Shuffle'));

    // Then the handler runs once
    expect(pressCount).toBe(1);
  });

  it('ignores presses while songs are being picked', () => {
    // Given a shuffle button that is still loading
    let pressCount = 0;
    render(<ShuffleButton isLoading onPress={() => (pressCount += 1)} />);

    // When the button is pressed
    fireEvent.click(screen.getByLabelText('Shuffle'));

    // Then nothing happens
    expect(pressCount).toBe(0);
  });
});
