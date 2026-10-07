import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';

import { LyricsText } from './LyricsText';

describe('LyricsText', () => {
  it('shows the loading message while lyrics are being looked up', () => {
    // Given a lookup in progress

    // When the lyrics text renders
    render(<LyricsText lyrics={{ status: 'loading' }} />);

    // Then the loading message is visible
    expect(screen.getByText('Loading lyrics…')).toBeTruthy();
  });

  it('shows the lyrics once they are ready', () => {
    // Given found lyrics

    // When the lyrics text renders
    render(<LyricsText lyrics={{ status: 'ready', lyrics: 'First line' }} />);

    // Then the lyrics are visible
    expect(screen.getByText('First line')).toBeTruthy();
  });

  it('tells the user when no lyrics were found', () => {
    // Given a lookup that found nothing

    // When the lyrics text renders
    render(<LyricsText lyrics={{ status: 'missing' }} />);

    // Then the missing message is visible
    expect(screen.getByText('No lyrics found')).toBeTruthy();
  });
});
