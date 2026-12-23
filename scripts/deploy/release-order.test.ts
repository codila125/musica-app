import { describe, expect, it } from 'bun:test';

const read = (path: string): Promise<string> => Bun.file(path).text();

describe('release order', () => {
  it('keeps a new version hidden until its APK is attached', async () => {
    // Given the release-please settings for the app
    const config: unknown = JSON.parse(await read('release-please-config.json'));

    // When a version is tagged
    // Then its release is a draft, and the tag exists for the next changelog to start from
    expect(config).toMatchObject({
      packages: { '.': { draft: true, 'force-tag-creation': true } },
    });
  });

  it('publishes the release only after uploading the APK', async () => {
    // Given the production workflow
    const workflow = await read('.github/workflows/deploy-production.yml');

    // When it reaches its last steps
    const upload = workflow.indexOf('gh release upload "$TAG" musica.apk');
    const publish = workflow.indexOf('gh release edit "$TAG" --draft=false');

    // Then the upload comes first
    expect(upload).toBeGreaterThan(-1);
    expect(publish).toBeGreaterThan(upload);
  });
});
