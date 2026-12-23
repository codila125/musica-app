import { describe, expect, it } from 'bun:test';

import { type ListenProgress, recordListen } from './listen-tracker';

const FOUR_MINUTE_TRACK = 240;

function makeListen(overrides: Partial<ListenProgress> = {}): ListenProgress {
  return {
    trackId: 'a',
    positionSeconds: 0,
    listenedSeconds: 0,
    isCounted: false,
    ...overrides,
  };
}

describe('recordListen', () => {
  it('starts a fresh listen when a new track begins', () => {
    // Given a listen counted for another track
    const progress = makeListen({ trackId: 'a', listenedSeconds: 200, isCounted: true });

    // When a sample arrives for a different track
    const result = recordListen(progress, {
      trackId: 'b',
      positionSeconds: 3,
      durationSeconds: 240,
    });

    // Then the new track starts with nothing listened
    expect(result.progress).toEqual(makeListen({ trackId: 'b', positionSeconds: 3 }));
    expect(result.isNewlyCounted).toBe(false);
  });

  it('adds normal playback progress to the listened time', () => {
    // Given a track listened to for 10 seconds
    const progress = makeListen({ positionSeconds: 10, listenedSeconds: 10 });

    // When playback moves half a second further
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 10.5,
      durationSeconds: FOUR_MINUTE_TRACK,
    });

    // Then the half second counts as listened
    expect(result.progress.listenedSeconds).toBe(10.5);
  });

  it('does not count a seek forward as listening', () => {
    // Given a track listened to for 10 seconds
    const progress = makeListen({ positionSeconds: 10, listenedSeconds: 10 });

    // When the listener seeks ahead to 200 seconds
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 200,
      durationSeconds: FOUR_MINUTE_TRACK,
    });

    // Then the skipped part is not listened time
    expect(result.progress.listenedSeconds).toBe(10);
  });

  it('counts the play once half the track has been listened to', () => {
    // Given a four-minute track listened to for just under two minutes
    const progress = makeListen({ positionSeconds: 119.5, listenedSeconds: 119.5 });

    // When playback crosses the two-minute mark
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 120,
      durationSeconds: FOUR_MINUTE_TRACK,
    });

    // Then the play is counted
    expect(result.isNewlyCounted).toBe(true);
    expect(result.progress.isCounted).toBe(true);
  });

  it('counts a long track after four minutes of listening', () => {
    // Given a twenty-minute track listened to for just under four minutes
    const progress = makeListen({ positionSeconds: 239.5, listenedSeconds: 239.5 });

    // When playback reaches four minutes of listening
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 240,
      durationSeconds: 1200,
    });

    // Then the play is counted before the halfway point
    expect(result.isNewlyCounted).toBe(true);
  });

  it('counts a play only once', () => {
    // Given a play that was already counted
    const progress = makeListen({ positionSeconds: 150, listenedSeconds: 150, isCounted: true });

    // When playback continues
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 150.5,
      durationSeconds: FOUR_MINUTE_TRACK,
    });

    // Then it is not counted again
    expect(result.isNewlyCounted).toBe(false);
  });

  it('never counts a track of thirty seconds or less', () => {
    // Given a thirty-second track listened to almost entirely
    const progress = makeListen({ positionSeconds: 29, listenedSeconds: 29 });

    // When playback reaches its end
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 29.5,
      durationSeconds: 30,
    });

    // Then the play is not counted
    expect(result.isNewlyCounted).toBe(false);
  });

  it('starts a new listen when a counted track starts over', () => {
    // Given a counted play near the end of a repeating track
    const progress = makeListen({ positionSeconds: 239, listenedSeconds: 239, isCounted: true });

    // When the track loops back to its start
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 0.5,
      durationSeconds: FOUR_MINUTE_TRACK,
    });

    // Then a new listen begins that can be counted again
    expect(result.progress).toEqual(makeListen({ positionSeconds: 0.5 }));
  });

  it('keeps the listened time when an uncounted track is rewound', () => {
    // Given a track listened to for 60 seconds without being counted
    const progress = makeListen({ positionSeconds: 60, listenedSeconds: 60 });

    // When the listener seeks back to 20 seconds
    const result = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 20,
      durationSeconds: FOUR_MINUTE_TRACK,
    });

    // Then the time already listened still counts toward this play
    expect(result.progress.listenedSeconds).toBe(60);
  });

  it('does not count a play again after a short rewind', () => {
    // Given a track that was counted at two minutes
    const progress = { trackId: 'a', positionSeconds: 120, listenedSeconds: 120, isCounted: true };

    // When it is rewound a little
    const update = recordListen(progress, {
      trackId: 'a',
      positionSeconds: 100,
      durationSeconds: 200,
    });

    // Then it stays counted
    expect(update.progress.isCounted).toBe(true);
  });
});
