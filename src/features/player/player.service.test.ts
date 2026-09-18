import { describe, expect, it } from 'bun:test';

import { advanceFinishedTrack, nextPlaybackAction } from './player.service';
import { makeQueue } from './test-helpers';

describe('nextPlaybackAction', () => {
  it('loads the track when nothing is playing', () => {
    // Given no track loaded
    const state = { currentTrackId: null, isPlaying: false };

    // When a track is tapped
    const action = nextPlaybackAction(state, 'a');

    // Then it loads that track
    expect(action).toBe('replace');
  });

  it('pauses when the playing track is tapped again', () => {
    // Given track "a" playing
    const state = { currentTrackId: 'a', isPlaying: true };

    // When the same track is tapped
    const action = nextPlaybackAction(state, 'a');

    // Then playback pauses
    expect(action).toBe('pause');
  });

  it('resumes when the paused track is tapped again', () => {
    // Given track "a" loaded but paused
    const state = { currentTrackId: 'a', isPlaying: false };

    // When the same track is tapped
    const action = nextPlaybackAction(state, 'a');

    // Then playback resumes
    expect(action).toBe('play');
  });

  it('switches when a different track is tapped', () => {
    // Given track "a" playing
    const state = { currentTrackId: 'a', isPlaying: true };

    // When another track is tapped
    const action = nextPlaybackAction(state, 'b');

    // Then the new track is loaded
    expect(action).toBe('replace');
  });
});

describe('advanceFinishedTrack', () => {
  it('does not skip a track while the finish status is still true', () => {
    // Given a queue where track "a" has just finished
    const queue = makeQueue(['a', 'b', 'c']);
    const firstAdvance = advanceFinishedTrack(queue, 'a', null);

    // When the same finish status is observed again for the newly loaded track
    const secondAdvance = advanceFinishedTrack(queue, 'b', firstAdvance.guardTrackId);

    // Then it waits for the next finish event instead of jumping to "c"
    expect(firstAdvance.nextTrack?.id).toBe('b');
    expect(secondAdvance.nextTrack).toBeNull();
    expect(secondAdvance.guardTrackId).toBe('b');
  });
});
