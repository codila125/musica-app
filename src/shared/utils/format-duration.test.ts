import { describe, expect, it } from 'bun:test';

import { formatDuration } from './format-duration';

describe('formatDuration', () => {
  it('formats minutes and seconds with a two-digit seconds field', () => {
    // Given a duration of one minute and five seconds
    const durationMs = 65_000;

    // When the duration is formatted for display
    const formatted = formatDuration(durationMs);

    // Then it uses the compact player time format
    expect(formatted).toBe('1:05');
  });
});
