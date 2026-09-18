import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';

import { TrackArtwork } from './TrackArtwork';

describe('TrackArtwork', () => {
  it('renders artwork for a track', () => {
    // Given a track with artwork
    const track = {
      id: 'track-1',
      uri: 'https://host/track-1.mp3',
      title: 'Track One',
      durationMs: 1000,
      artworkUrl: 'https://host/track-1.jpg',
    };

    // When its artwork is rendered
    render(<TrackArtwork track={track} testID="track-artwork" />);

    // Then the artwork view is present
    expect(screen.getByTestId('track-artwork')).toBeTruthy();
  });
});
