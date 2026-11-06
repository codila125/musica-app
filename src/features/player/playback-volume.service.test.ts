import { describe, expect, it } from 'bun:test';

import { type PlaybackVolumeInput, playbackVolume } from './playback-volume.service';

function makeInput(overrides: Partial<PlaybackVolumeInput> = {}): PlaybackVolumeInput {
  return { gainDb: undefined, isNormalizing: true, fadeFactor: 1, ...overrides };
}

describe('playbackVolume', () => {
  it('plays at full volume when the track has no gain', () => {
    // Given a track without loudness data

    // When its volume is worked out
    const volume = playbackVolume(makeInput());

    // Then it plays at full volume
    expect(volume).toBe(1);
  });

  it('turns a loud track down by its gain', () => {
    // Given a track that needs 20 dB less

    // When its volume is worked out
    const volume = playbackVolume(makeInput({ gainDb: -20 }));

    // Then it plays at a tenth of full volume
    expect(volume).toBeCloseTo(0.1);
  });

  it('caps a quiet track at full volume', () => {
    // Given a track that would need boosting by 3 dB

    // When its volume is worked out
    const volume = playbackVolume(makeInput({ gainDb: 3 }));

    // Then it stays at full volume, the most the player allows
    expect(volume).toBe(1);
  });

  it('ignores the gain when normalization is off', () => {
    // Given a loud track with normalization turned off

    // When its volume is worked out
    const volume = playbackVolume(makeInput({ gainDb: -20, isNormalizing: false }));

    // Then it plays at full volume
    expect(volume).toBe(1);
  });

  it('applies the sleep fade on top of the gain', () => {
    // Given a loud track halfway through a sleep fade-out

    // When its volume is worked out
    const volume = playbackVolume(makeInput({ gainDb: -20, fadeFactor: 0.5 }));

    // Then both reductions apply
    expect(volume).toBeCloseTo(0.05);
  });
});
