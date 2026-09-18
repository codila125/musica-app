import { describe, expect, it } from 'bun:test';

import { readJson } from './read-json';

describe('readJson', () => {
  it('returns the decoded response body', async () => {
    // Given a response with valid JSON
    const response = new Response('{"count":2}');

    // When the response body is read
    const body = await readJson(response);

    // Then the decoded value is returned
    expect(body).toEqual({ count: 2 });
  });

  it('returns null when the response body is not JSON', async () => {
    // Given a response with an invalid JSON body
    const response = new Response('not-json');

    // When the response body is read
    const body = await readJson(response);

    // Then parsing failure is represented by null
    expect(body).toBeNull();
  });
});
