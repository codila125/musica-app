import { describe, expect, it } from 'bun:test';
import { activeLineIndex } from './synced-lyrics.service';

const LINES = [
  { startSeconds: 5, text: 'First line' },
  { startSeconds: 10, text: 'Second line' },
];

describe('activeLineIndex', () => {
  it('highlights nothing during the intro', () => {
    // Given a song that has just started

    // When looking for the line being sung
    const index = activeLineIndex(LINES, 1);

    // Then no line is active yet
    expect(index).toBe(-1);
  });

  it('stays on a line until the next one starts', () => {
    // Given playback between two lines

    // When looking for the line being sung
    const index = activeLineIndex(LINES, 8);

    // Then the earlier line is still active
    expect(index).toBe(0);
  });

  it('keeps the last line active to the end', () => {
    // Given playback after the final line

    // When looking for the line being sung
    const index = activeLineIndex(LINES, 200);

    // Then the final line stays active
    expect(index).toBe(1);
  });
});
