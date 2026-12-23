import { describe, expect, it } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assetLicenseTexts } from './collect-licenses';

describe('assetLicenseTexts', () => {
  it('finds the licences of the fonts inside a crate', async () => {
    // Given a crate with a font, its licence, and a licence that is not about an asset
    const crate = await mkdtemp(join(tmpdir(), 'crate-'));
    await Bun.write(join(crate, 'assets/fonts/Inter-Regular.ttf'), 'font');
    await Bun.write(join(crate, 'assets/fonts/Inter-LICENSE.txt'), 'Open Font License');
    await Bun.write(join(crate, 'tests/LICENSE.txt'), 'of the tests');

    // When its assets are searched
    const texts = await assetLicenseTexts(crate);
    await rm(crate, { recursive: true });

    // Then only the font's licence is there
    expect(texts).toEqual(['Open Font License']);
  });
});
