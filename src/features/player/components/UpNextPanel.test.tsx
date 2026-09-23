import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { UpNextPanel } from './UpNextPanel';

const CURRENT_TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

const NEXT_TRACK: Track = {
  id: 'track-2',
  uri: 'file:///music/track-2.mp3',
  title: 'Track Two',
  durationMs: 1000,
};

describe('UpNextPanel', () => {
  it('selects an upcoming track', () => {
    // Given an upcoming track in the player queue
    let selectedTrackId = '';
    render(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={[NEXT_TRACK]}
        onSelectTrack={(track) => {
          selectedTrackId = track.id;
        }}
      />,
    );

    // When the upcoming track is selected
    fireEvent.click(screen.getByLabelText('Play Track Two'));

    // Then it is sent to the player
    expect(selectedTrackId).toBe(NEXT_TRACK.id);
  });
});
