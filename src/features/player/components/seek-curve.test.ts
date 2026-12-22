import { describe, expect, it } from 'bun:test';

import {
  isNearCurve,
  playedShare,
  type SeekCurve,
  seekAngleAt,
  seekCurveFor,
  seekShareAt,
  steppedTime,
} from './seek-curve';

function makeCurve(): SeekCurve {
  return seekCurveFor({ width: 411, lift: 9, halfWidth: 183 });
}

describe('seek curve', () => {
  it('runs just outside the rim and falls away towards its ends', () => {
    // Given a phone's record

    // When its seek curve is worked out
    const curve = makeCurve();

    // Then it is 9 further out than the rim and ends about 30 lower
    expect(curve.radius).toBeCloseTo(411 * 1.362 + 9);
    expect(curve.drop).toBeGreaterThan(29);
    expect(curve.drop).toBeLessThan(31);
  });

  it('puts the middle of the song at the top', () => {
    // Given a curve
    const curve = makeCurve();

    // When half the song has played
    const angle = seekAngleAt(0.5, curve);

    // Then the playhead is at the top
    expect(angle).toBe(0);
  });

  it('reads back the share it placed', () => {
    // Given a playhead placed at a third of the song
    const curve = makeCurve();
    const offset = Math.sin(seekAngleAt(1 / 3, curve)) * curve.radius;

    // When the same spot is touched
    const share = seekShareAt(offset, curve);

    // Then it means a third of the song
    expect(share).toBeCloseTo(1 / 3);
  });

  it('stays within the song when a drag passes either end', () => {
    // Given a curve
    const curve = makeCurve();

    // When the finger leaves the curve on each side
    const shares = [seekShareAt(-400, curve), seekShareAt(400, curve)];

    // Then the song starts and ends there
    expect(shares).toEqual([0, 1]);
  });

  it('accepts touches along the curve and leaves those beside it', () => {
    // Given a curve with a reach of 22
    const curve = makeCurve();

    // When touches land on its low end, and at the same height below its top
    const onEnd = isNearCurve({ offset: 180, drop: 44 }, curve, 22);
    const underTop = isNearCurve({ offset: 0, drop: 44 }, curve, 22);
    const pastEnd = isNearCurve({ offset: 230, drop: 30 }, curve, 22);

    // Then only the one on the curve counts
    expect([onEnd, underTop, pastEnd]).toEqual([true, false, false]);
  });
});

describe('playedShare', () => {
  it('is empty while the length is unknown', () => {
    // Given a song that has not reported its length

    // When its share is worked out
    const share = playedShare(12, 0);

    // Then nothing has played
    expect(share).toBe(0);
  });

  it('never passes the end', () => {
    // Given a position slightly past the reported length

    // When its share is worked out
    const share = playedShare(61, 60);

    // Then the song is complete
    expect(share).toBe(1);
  });
});

describe('steppedTime', () => {
  it('keeps steps inside the song', () => {
    // Given a minute-long song

    // When it is stepped back from near the start and forward from near the end
    const times = [
      steppedTime({ currentTime: 4, duration: 60, step: -10 }),
      steppedTime({ currentTime: 30, duration: 60, step: 10 }),
      steppedTime({ currentTime: 55, duration: 60, step: 10 }),
    ];

    // Then the ends hold
    expect(times).toEqual([0, 40, 60]);
  });
});
