import { describe, expect, it, spyOn } from 'bun:test';
import { Image } from 'expo-image';

import { releasePictures } from './picture-memory';

describe('releasePictures', () => {
  it('says so when the pictures could not be freed', async () => {
    // Given a phone that refuses
    const problem = new Error('no activity');
    const clear = spyOn(Image, 'clearMemoryCache').mockRejectedValue(problem);
    const warn = spyOn(console, 'warn').mockImplementation(() => {});

    // When pictures are released
    releasePictures();
    await Promise.resolve();
    await Promise.resolve();

    // Then the app goes on and the failure is logged
    expect(warn).toHaveBeenCalledWith('Failed to release pictures', problem);
    clear.mockRestore();
    warn.mockRestore();
  });
});
