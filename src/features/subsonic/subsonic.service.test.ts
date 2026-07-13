import { describe, expect, it } from 'bun:test';

import { buildAuthParams, parsePingResponse, parseScanCount } from './subsonic.service';

describe('buildAuthParams', () => {
  it('includes the user, token, salt, client and json format', () => {
    // Given a username, token and salt
    const params = buildAuthParams({ username: 'alice', token: 'deadbeef', salt: 'abc' });

    // When inspected
    // Then it carries the Subsonic auth query fields
    expect(params).toContain('u=alice');
    expect(params).toContain('t=deadbeef');
    expect(params).toContain('s=abc');
    expect(params).toContain('c=Musica');
    expect(params).toContain('f=json');
  });

  it('url-encodes the username', () => {
    // Given a username with a reserved character
    const params = buildAuthParams({ username: 'a b&c', token: 't', salt: 's' });

    // When inspected
    // Then the username is form-encoded (space as +, reserved chars escaped)
    expect(params).toContain('u=a+b%26c');
  });
});

describe('parsePingResponse', () => {
  it('succeeds when the server reports ok', () => {
    // Given an ok ping response
    const payload = { 'subsonic-response': { status: 'ok', version: '1.16.1' } };

    // When parsed
    const result = parsePingResponse(payload);

    // Then it succeeds
    expect(result.ok).toBe(true);
  });

  it('fails with the server message when status is failed', () => {
    // Given a failed ping with an error message
    const payload = {
      'subsonic-response': {
        status: 'failed',
        error: { code: 40, message: 'Wrong username or password.' },
      },
    };

    // When parsed
    const result = parsePingResponse(payload);

    // Then it fails carrying that message
    expect(result).toEqual({ ok: false, error: 'Wrong username or password.' });
  });
});

describe('parseScanCount', () => {
  it('reads the scanned media count', () => {
    // Given a scan-status response with a count
    const payload = { 'subsonic-response': { status: 'ok', scanStatus: { scanning: false, count: 1234 } } };

    // When parsed
    const result = parseScanCount(payload);

    // Then it yields the count
    expect(result).toEqual({ ok: true, value: 1234 });
  });

  it('fails when the count is missing', () => {
    // Given a response without a scan count
    const payload = { 'subsonic-response': { status: 'ok', scanStatus: { scanning: false } } };

    // When parsed
    const result = parseScanCount(payload);

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });
});
