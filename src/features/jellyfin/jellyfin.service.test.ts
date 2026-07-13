import { describe, expect, it } from 'bun:test';

import {
  buildAuthHeader,
  normalizeServerUrl,
  parseAuthResponse,
  parseCountResponse,
} from './jellyfin.service';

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

describe('buildAuthHeader', () => {
  it('includes client identity without a token', () => {
    // Given a device id and no token
    const header = buildAuthHeader({ deviceId: 'dev-1' });

    // When inspected
    // Then it carries the MediaBrowser client fields and no Token
    expect(header).toContain('MediaBrowser');
    expect(header).toContain('Client="Musica"');
    expect(header).toContain('DeviceId="dev-1"');
    expect(header).not.toContain('Token=');
  });

  it('appends the token when one is provided', () => {
    // Given a device id and a token
    const header = buildAuthHeader({ deviceId: 'dev-1', token: 'abc123' });

    // When inspected
    // Then the token is present
    expect(header).toContain('Token="abc123"');
  });
});

describe('parseAuthResponse', () => {
  it('extracts token and userId from a valid payload', () => {
    // Given a well-formed auth response
    const payload = { AccessToken: 'tok', User: { Id: 'user-9' } };

    // When parsed
    const result = parseAuthResponse(payload);

    // Then it yields the token and userId
    expect(result).toEqual({ ok: true, value: { token: 'tok', userId: 'user-9' } });
  });

  it('fails when the token is missing', () => {
    // Given a payload without an access token
    const payload = { User: { Id: 'user-9' } };

    // When parsed
    const result = parseAuthResponse(payload);

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });
});

describe('parseCountResponse', () => {
  it('reads the total record count', () => {
    // Given an items response with a total count
    const payload = { Items: [], TotalRecordCount: 42 };

    // When parsed
    const result = parseCountResponse(payload);

    // Then it yields the count
    expect(result).toEqual({ ok: true, value: 42 });
  });

  it('fails when the count field is absent', () => {
    // Given a payload with no count
    const payload = { Items: [] };

    // When parsed
    const result = parseCountResponse(payload);

    // Then it reports a failure
    expect(result.ok).toBe(false);
  });
});
