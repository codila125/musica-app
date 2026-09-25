import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { ShuffleButton } from './ShuffleButton';

describe('ShuffleButton', () => {
  it('announces when repeat-current-track mode is active', () => {
    // Given the repeat-current-track mode
    const handlePress = () => {};

    // When the playback mode button renders
    render(<ShuffleButton playbackMode="repeat" onPress={handlePress} />);

    // Then assistive technology can identify the active mode
    expect(screen.getByLabelText('Repeat current track')).toBeTruthy();
  });

  it('renders a shuffle icon inside the button', () => {
    // Given a shuffle button
    const handlePress = () => {};

    // When it renders
    render(<ShuffleButton playbackMode="normal" onPress={handlePress} />);

    // Then the shuffle icon is visible
    expect(screen.getByTestId('shuffle-icon')).toBeTruthy();
  });

  it('exposes a stable shuffle button identifier for automation', () => {
    // Given a shuffle button
    const handlePress = () => {};

    // When it renders
    render(<ShuffleButton playbackMode="normal" onPress={handlePress} />);

    // Then the native button has a stable identifier
    expect(screen.getByTestId('shuffle-button')).toBeTruthy();
  });

  it('calls the handler when pressed', () => {
    // Given a shuffle button with a press handler
    let pressCount = 0;
    const handlePress = () => {
      pressCount += 1;
    };

    // When the button is pressed
    render(<ShuffleButton playbackMode="normal" onPress={handlePress} />);
    fireEvent.click(screen.getByTestId('shuffle-button'));

    // Then the handler runs once
    expect(pressCount).toBe(1);
  });
});
