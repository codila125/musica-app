import { describe, expect, it } from 'bun:test';

import { redactSensitiveText } from './redact-sensitive-text';

describe('redactSensitiveText', () => {
  it('replaces a Subsonic URL with its u, t and s params whole', () => {
    // Given text holding a Subsonic URL with auth params
    const text =
      'GET https://music.example.com:4533/rest/ping.view?u=alice&t=abc123&s=salt99 failed';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then the URL is gone and the rest stays
    expect(redacted).toBe('GET [redacted] failed');
  });

  it('replaces a LAN URL carrying an ApiKey whole', () => {
    // Given text holding the credential shape
    const text = 'http://192.168.1.10:8096/Audio/x/stream?ApiKey=k3y';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then only the credential value is replaced
    expect(redacted).toBe('[redacted]');
  });

  it('replaces the whole value of a Jellyfin Authorization header line', () => {
    // Given text holding the credential shape
    const text = 'Authorization: MediaBrowser Client="Musica", Token="secret-token"';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then only the credential value is replaced
    expect(redacted).toBe('Authorization: [redacted]');
  });

  it('replaces the value of an X-Emby-Token assignment', () => {
    // Given text holding the credential shape
    const text = 'X-Emby-Token=abc';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then only the credential value is replaced
    expect(redacted).toBe('X-Emby-Token=[redacted]');
  });

  it('replaces a JSON AccessToken value that holds an escaped quote', () => {
    // Given text holding the credential shape
    const text = '{"AccessToken":"tok\\"en"}';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then only the credential value is replaced
    expect(redacted).toBe('{"AccessToken":"[redacted]"}');
  });

  it('replaces the Jellyfin login body Username and Pw values', () => {
    // Given text holding the Jellyfin login body
    const text = '{"Username":"jelly-user","Pw":"jelly-secret"}';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then both values are replaced
    expect(redacted).toBe('{"Username":"[redacted]","Pw":"[redacted]"}');
  });

  it('replaces bare api_key and password params', () => {
    // Given text holding the credential shape
    const text = 'api_key=k3y&password=hunter2';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then only the credential value is replaced
    expect(redacted).toBe('api_key=[redacted]&password=[redacted]');
  });

  it('replaces bare u and p params', () => {
    // Given text holding the credential shape
    const text = 'u=alice&p=enc:6869';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then only the credential value is replaced
    expect(redacted).toBe('u=[redacted]&p=[redacted]');
  });

  it('leaves text without credentials unchanged', () => {
    // Given text holding the credential shape
    const text = 'items=3 at t';

    // When it is redacted
    const redacted = redactSensitiveText(text);

    // Then only the credential value is replaced
    expect(redacted).toBe('items=3 at t');
  });
});
