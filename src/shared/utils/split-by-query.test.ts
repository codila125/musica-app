import { describe, expect, it } from 'bun:test';

import { splitByQuery } from './split-by-query';

function matches(text: string, query: string): readonly string[] {
  return splitByQuery(text, query)
    .filter((part) => part.isMatch)
    .map((part) => part.text);
}

describe('splitByQuery', () => {
  it('keeps the text whole when nothing is searched for', () => {
    // Given a title and a blank search
    const title = 'Love Story';

    // When it is split
    const parts = splitByQuery(title, '  ');

    // Then there is one part that does not match
    expect(parts).toEqual([{ text: 'Love Story', isMatch: false, start: 0 }]);
  });

  it('finds a match in any case and keeps the title as written', () => {
    // Given a title with the searched word in the middle
    const title = 'Our Love Song';

    // When it is split
    const parts = splitByQuery(title, 'love');

    // Then the word is set apart as it was written
    expect(parts).toEqual([
      { text: 'Our ', isMatch: false, start: 0 },
      { text: 'Love', isMatch: true, start: 4 },
      { text: ' Song', isMatch: false, start: 8 },
    ]);
  });

  it('finds every word of the search', () => {
    // Given a search for two words
    const query = 'love queen';

    // When a title has both
    const found = matches('Queen of Love', query);

    // Then both are found
    expect(found).toEqual(['Queen', 'Love']);
  });

  it('treats punctuation as plain text', () => {
    // Given a search with characters that mean something in a pattern
    const query = '(live) [1/2]';

    // When a title has them
    const found = matches('Song (Live) [1/2]', query);

    // Then they are found as written
    expect(found).toEqual(['(Live)', '[1/2]']);
  });
});
