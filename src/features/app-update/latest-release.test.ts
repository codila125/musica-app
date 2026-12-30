import { afterEach, describe, expect, it } from 'bun:test';

import {
  capturedRequest,
  rejectWith,
  respondUntilAborted,
  respondWith,
  respondWithCapturedJson,
  respondWithJson,
  respondWithStalledBody,
  restoreFetch,
} from '@/shared/remote-source/fetch.test-support';

import { fetchLatestVersion, isNewerVersion } from './latest-release';

afterEach(restoreFetch);

describe('fetchLatestVersion', () => {
  it('reads the version from the latest release tag', async () => {
    // Given GitHub answers with a tagged release
    respondWithCapturedJson({ tag_name: 'v1.4.0' });

    // When asking for the latest version
    const version = await fetchLatestVersion();

    // Then the tag is read without its prefix
    expect(version).toBe('1.4.0');
    expect(capturedRequest.url).toBe(
      'https://api.github.com/repos/codila125/musica-app/releases/latest',
    );
  });

  it.each([
    ['no tag', {}],
    ['a tag that is not a version', { tag_name: 'desktop-v1.4.0' }],
    ['a pre-release tag', { tag_name: 'v2.0.0-rc.1' }],
    ['a tag that is not text', { tag_name: 14 }],
    ['nothing', null],
  ])('fails on an answer with %s', async (_name, body) => {
    // Given a malformed answer
    respondWithJson(body);

    // When asking for the latest version
    const request = fetchLatestVersion();

    // Then it fails
    await expect(request).rejects.toThrow('no version');
  });

  it('fails when GitHub refuses the request', async () => {
    // Given the rate limit is used up
    respondWith(new Response('{}', { status: 403 }));

    // When asking for the latest version
    const request = fetchLatestVersion();

    // Then it fails
    await expect(request).rejects.toThrow('403');
  });

  it('fails when the phone is offline', async () => {
    // Given no connection
    rejectWith(new Error('Network request failed'));

    // When asking for the latest version
    const request = fetchLatestVersion();

    // Then it fails
    await expect(request).rejects.toThrow('Network request failed');
  });

  it('gives up when no answer arrives in time', async () => {
    // Given a server that never answers
    respondUntilAborted();

    // When asking for the latest version
    const request = fetchLatestVersion({ timeoutMs: 1 });

    // Then the request is abandoned
    await expect(request).rejects.toThrow('aborted');
  });

  it('gives up when the answer stops halfway', async () => {
    // Given a server that falls silent after its headers
    respondWithStalledBody();

    // When asking for the latest version
    const request = fetchLatestVersion({ timeoutMs: 1 });

    // Then the request is abandoned
    await expect(request).rejects.toThrow('aborted');
  });
});

describe('isNewerVersion', () => {
  it.each([
    ['1.10.0', '1.9.0', true],
    ['2.0.0', '1.99.99', true],
    ['1.3.1', '1.3.0', true],
    ['1.3.0', '1.3.0', false],
    ['1.9.0', '1.10.0', false],
  ])('compares %s with installed %s by number', (candidate, installed, expected) => {
    // Given two versions

    // When they are compared
    const isNewer = isNewerVersion(candidate, installed);

    // Then each part counts as a number
    expect(isNewer).toBe(expected);
  });
});
