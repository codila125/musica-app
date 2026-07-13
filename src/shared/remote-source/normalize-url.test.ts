import { describe, expect, it } from 'bun:test';

import { normalizeServerUrl } from './normalize-url';

describe('normalizeServerUrl', () => {
  it('strips a trailing slash', () => {
    // Given a url with a trailing slash
    const raw = 'https://jelly.example.com/';

    // When normalized
    const url = normalizeServerUrl(raw);

    // Then the slash is removed
    expect(url).toBe('https://jelly.example.com');
  });

  it('defaults to https when no scheme is given', () => {
    // Given a bare host with no scheme
    const raw = 'jelly.example.com';

    // When normalized
    const url = normalizeServerUrl(raw);

    // Then https is prepended
    expect(url).toBe('https://jelly.example.com');
  });

  it('preserves an explicit http scheme and trims whitespace', () => {
    // Given an http url padded with spaces
    const raw = '  http://192.168.1.5:8096  ';

    // When normalized
    const url = normalizeServerUrl(raw);

    // Then the scheme stays http and whitespace is gone
    expect(url).toBe('http://192.168.1.5:8096');
  });
});
