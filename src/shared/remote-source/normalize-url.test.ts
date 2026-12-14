import { describe, expect, it } from 'bun:test';

import { validateServerUrl } from './normalize-url';

describe('validateServerUrl', () => {
  it('strips a trailing slash', () => {
    // Given a url with a trailing slash
    const raw = 'https://jelly.example.com/';

    // When validated
    const result = validateServerUrl(raw);

    // Then the slash is removed
    expect(result).toEqual({ status: 'valid', url: 'https://jelly.example.com' });
  });

  it('defaults to https when no scheme is given', () => {
    // Given a bare host with no scheme
    const raw = 'jelly.example.com';

    // When validated
    const result = validateServerUrl(raw);

    // Then https is prepended
    expect(result).toEqual({ status: 'valid', url: 'https://jelly.example.com' });
  });

  it('preserves an explicit http scheme and port and trims whitespace', () => {
    // Given an http url with a port padded with spaces
    const raw = '  http://192.168.1.5:8096  ';

    // When validated
    const result = validateServerUrl(raw);

    // Then the scheme and port stay and whitespace is gone
    expect(result).toEqual({ status: 'valid', url: 'http://192.168.1.5:8096' });
  });

  it('keeps a reverse-proxy path prefix without its trailing slash', () => {
    // Given a url served under a path prefix
    const raw = 'https://host.example.com/jellyfin/';

    // When validated
    const result = validateServerUrl(raw);

    // Then the prefix is kept
    expect(result).toEqual({ status: 'valid', url: 'https://host.example.com/jellyfin' });
  });

  it('drops the query string and fragment', () => {
    // Given a url carrying a query and a fragment
    const raw = 'https://host.example.com/jellyfin?token=abc#top';

    // When validated
    const result = validateServerUrl(raw);

    // Then only the origin and path remain
    expect(result).toEqual({ status: 'valid', url: 'https://host.example.com/jellyfin' });
  });

  it('accepts a bare host with a port', () => {
    // Given a host and port without a scheme
    const raw = 'music.example.com:4533';

    // When validated
    const result = validateServerUrl(raw);

    // Then https is assumed and the port is kept
    expect(result).toEqual({ status: 'valid', url: 'https://music.example.com:4533' });
  });

  it('rejects an empty address', () => {
    // Given a blank input
    const raw = '   ';

    // When validated
    const result = validateServerUrl(raw);

    // Then the user is asked for an address
    expect(result).toEqual({
      status: 'invalid',
      reason: 'Enter a server address like https://music.example.com',
    });
  });

  it('rejects an unparseable address', () => {
    // Given text that is not a url
    const raw = 'http://exa mple.com';

    // When validated
    const result = validateServerUrl(raw);

    // Then it is invalid
    expect(result.status).toBe('invalid');
  });

  it('rejects schemes other than http and https', () => {
    // Given an ftp url
    const raw = 'ftp://files.example.com';

    // When validated
    const result = validateServerUrl(raw);

    // Then it is invalid with a scheme reason
    expect(result).toEqual({
      status: 'invalid',
      reason: 'Only http:// and https:// server addresses are supported.',
    });
  });

  it('rejects embedded credentials', () => {
    // Given a url with a username and password
    const raw = 'https://ana:secret@music.example.com';

    // When validated
    const result = validateServerUrl(raw);

    // Then the user is told to use the login fields
    expect(result).toEqual({
      status: 'invalid',
      reason:
        'Remove the username and password from the address and enter them in the login fields instead.',
    });
  });

  it('rejects a username without a password', () => {
    // Given a url with only a username
    const raw = 'https://ana@music.example.com';

    // When validated
    const result = validateServerUrl(raw);

    // Then it is invalid
    expect(result.status).toBe('invalid');
  });

  it('rejects an address without a hostname', () => {
    // Given a scheme with no host
    const raw = 'https://';

    // When validated
    const result = validateServerUrl(raw);

    // Then it is invalid
    expect(result.status).toBe('invalid');
  });
});
