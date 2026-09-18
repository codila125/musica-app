import { describe, expect, it } from 'bun:test';

import { unwrapParseResult } from './parse-result';

describe('unwrapParseResult', () => {
  it('returns the value from a successful parse', () => {
    // Given a successful parse result
    const result = { ok: true as const, value: ['track'] };

    // When the result is unwrapped
    const value = unwrapParseResult(result);

    // Then the parsed value is returned
    expect(value).toEqual(['track']);
  });

  it('throws the parse error from a failed parse', () => {
    // Given a failed parse result
    const result = { ok: false as const, error: 'Invalid response' };

    // When the result is unwrapped
    const unwrap = () => unwrapParseResult(result);

    // Then the failure is raised with its message
    expect(unwrap).toThrow('Invalid response');
  });
});
