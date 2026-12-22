import { describe, expect, it } from 'bun:test';

import {
  ENTERED_MS,
  LAUNCH_MS,
  launchFrameAt,
  letterFrameAt,
  restingRimHeight,
} from './launch-timeline';

const PLACES = { rimHeight: 260, drop: 150 } as const;

describe('launchFrameAt', () => {
  it('starts from the native splash: the mark alone, in place', () => {
    // Given the native splash has just gone

    // When the first frame is drawn
    const frame = launchFrameAt(0, PLACES);

    // Then only the mark shows and the record waits below the screen
    expect(frame.markOpacity).toBe(1);
    expect(frame.markShift).toBe(0);
    expect(frame.clothOpacity).toBe(0);
    expect(frame.recordShift).toBe(PLACES.rimHeight);
  });

  it('has the sun up behind a still record once it has risen', () => {
    // Given the way in

    // When it is over
    const frame = launchFrameAt(ENTERED_MS, PLACES);

    // Then the sun stands above the rim and the mark is gone
    expect(frame.recordShift).toBe(0);
    expect(frame.sunShift).toBeLessThan(launchFrameAt(150, PLACES).sunShift);
    expect(frame.markOpacity).toBe(0);
  });

  it('hides the word until its letters come, as its texture would show without them', () => {
    // Given the way in, before the first letter

    // When a frame is drawn
    const frame = launchFrameAt(300, PLACES);

    // Then there is no trace of the word
    expect(frame.wordOpacity).toBe(0);
  });

  it('is completely still once it is in, so the app can load behind it', () => {
    // Given the way in is over

    // When the frames before and after the wait are compared
    const before = launchFrameAt(ENTERED_MS, PLACES);
    const after = launchFrameAt(ENTERED_MS + 1, PLACES);

    // Then nothing jumps
    expect(before.recordTurn).toBeCloseTo(0);
    expect(after.sunShift).toBeCloseTo(before.sunShift, 1);
    expect(after.wordOpacity).toBeCloseTo(before.wordOpacity, 1);
    expect(before.clothOpacity).toBe(1);
  });

  it('drops the record to the nav before the app is fully shown', () => {
    // Given the record travels from 1500 ms for 750 ms

    // When it lands
    const frame = launchFrameAt(2250, PLACES);

    // Then it is where the nav is, unturned, with the small sun hidden
    expect(frame.recordShift).toBe(PLACES.drop);
    expect(frame.recordTurn).toBeCloseTo(0);
    expect(frame.sunOpacity).toBe(0);
  });

  it('leaves nothing over the app at the end', () => {
    // Given the whole animation

    // When its last frame is drawn
    const frame = launchFrameAt(LAUNCH_MS, PLACES);

    // Then every layer is clear
    expect(frame.clothOpacity).toBe(0);
    expect(frame.wordOpacity).toBe(0);
    expect(frame.recordOpacity).toBe(0);
  });
});

describe('letterFrameAt', () => {
  it('brings the letters in one after another', () => {
    // Given the word has started to arrive

    // When two letters are compared at the same moment
    const first = letterFrameAt(760, 0);
    const last = letterFrameAt(760, 5);

    // Then the first is ahead of the last
    expect(first.opacity).toBeGreaterThan(last.opacity);
    expect(first.shift).toBeLessThan(last.shift);
  });

  it('settles every letter in place', () => {
    // Given all letters have had time to arrive

    // When the last letter is looked at
    const last = letterFrameAt(ENTERED_MS, 5);

    // Then it is fully shown and on the line
    expect(last).toEqual({ opacity: 1, shift: 0 });
  });
});

describe('restingRimHeight', () => {
  it('stays inside the record picture on a phone', () => {
    // Given an ordinary phone

    // When the record's resting height is asked for
    const height = restingRimHeight({ width: 411, height: 890 });

    // Then the picture, 0.68 of the width deep, still covers it
    expect(height).toBeLessThan(411 * 0.68);
    expect(height).toBeGreaterThan(240);
  });

  it('leaves room for the word on a short screen', () => {
    // Given a small phone

    // When the record's resting height is asked for
    const height = restingRimHeight({ width: 360, height: 640 });

    // Then the sun above it stays clear of the word
    expect(height).toBeLessThan(215);
  });
});
