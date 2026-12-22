import { beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';

import { mockModuleForFile } from '@/lib/mock-module.test-support';

import type { AudioTags } from './audio-tags';

const readTags = mock(async (_ids: readonly string[]): Promise<AudioTags> => ({}));
await mockModuleForFile('expo', () => ({
  requireOptionalNativeModule: () => ({ getTagsAsync: readTags }),
}));

const { fetchAudioTags } = await import('./audio-tags');

const FIRST = 'content://media/external/audio/media/41';
const SECOND = 'content://media/external/audio/media/42';

beforeEach(() => readTags.mockReset());

describe('fetchAudioTags', () => {
  it('returns the tags of each file under its asset id', async () => {
    // Given a phone that knows the tags of one of two files
    readTags.mockResolvedValue({ '41': { title: 'Midnight City', artist: 'M83' } });

    // When both are asked for
    const tags = await fetchAudioTags([FIRST, SECOND]);

    // Then the tagged one has them
    expect(readTags).toHaveBeenCalledWith(['41', '42']);
    expect(tags).toEqual({ [FIRST]: { title: 'Midnight City', artist: 'M83' } });
  });

  it('does not bother the phone when there are no files', async () => {
    // Given an empty page

    // When its tags are asked for
    const tags = await fetchAudioTags([]);

    // Then nothing is read
    expect(tags).toEqual({});
    expect(readTags).not.toHaveBeenCalled();
  });

  it('still lists the music when the tags cannot be read', async () => {
    // Given a phone that refuses
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    readTags.mockRejectedValue(new Error('no access'));

    // When tags are asked for
    const tags = await fetchAudioTags([FIRST]);

    // Then there are none, and the reason is logged
    expect(tags).toEqual({});
    expect(warning).toHaveBeenCalledWith('Could not read audio tags', expect.any(Error));
    warning.mockRestore();
  });
});
