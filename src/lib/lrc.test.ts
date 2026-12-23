import { describe, expect, it } from 'bun:test';
import { formatLrcLine, parseLrc } from './lrc';

describe('parseLrc', () => {
  it('reads every line of a file that was saved on Windows', () => {
    // Given lyrics with Windows line endings
    const text = '[00:01.00]One\r\n[00:02.00]Two\r\n[00:03.00]Three\r\n';

    // When they are read
    const lines = parseLrc(text);

    // Then no line is lost
    expect(lines?.map((line) => line.text)).toEqual(['One', 'Two', 'Three']);
  });

  it('reads each line with the second it starts at', () => {
    // Given lyrics with timings
    const text = '[00:01.50] First line\n[01:02.25]Second line';

    // When they are parsed
    const lines = parseLrc(text);

    // Then every line knows when it is sung
    expect(lines).toEqual([
      { startSeconds: 1.5, text: 'First line' },
      { startSeconds: 62.25, text: 'Second line' },
    ]);
  });

  it('repeats a line that lists several timings, in song order', () => {
    // Given a chorus written once with two timings
    const text = '[00:03.00][00:09.00] Chorus\n[00:06.00] Verse';

    // When the lyrics are parsed
    const lines = parseLrc(text);

    // Then the chorus appears at both moments
    expect(lines?.map((line) => line.text)).toEqual(['Chorus', 'Verse', 'Chorus']);
  });

  it('leaves out song details and word timings', () => {
    // Given lyrics with a header and per-word timings
    const text = '[ar:Artist One]\n[00:01.00] <00:01.00> First <00:01.40> line';

    // When they are parsed
    const lines = parseLrc(text);

    // Then only the readable line remains
    expect(lines).toEqual([{ startSeconds: 1, text: 'First line' }]);
  });

  it('reports plain lyrics as having no timings', () => {
    // Given lyrics without timings
    const text = '[Chorus]\nFirst line';

    // When they are parsed
    const lines = parseLrc(text);

    // Then there is nothing to follow
    expect(lines).toBeNull();
  });
});

describe('formatLrcLine', () => {
  it('writes a line that reads back at the same moment', () => {
    // Given a line sung just after the first minute

    // When it is written with its timing
    const line = formatLrcLine(61_239, 'First line');

    // Then the timing keeps its precision
    expect(line).toBe('[01:01.239] First line');
    expect(parseLrc(line)).toEqual([{ startSeconds: 61.239, text: 'First line' }]);
  });
});
