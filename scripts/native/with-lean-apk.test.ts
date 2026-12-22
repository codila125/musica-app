import { describe, expect, it } from 'bun:test';

import { addLeanPackaging } from './with-lean-apk';

const GENERATED = "android {\n    namespace 'np.com.psbaral.musica'\n}\n";

describe('addLeanPackaging', () => {
  it('compresses the code and keeps only the language the app speaks', () => {
    // Given the build file Expo generates

    // When the packaging rules are added
    const buildFile = addLeanPackaging(GENERATED);

    // Then they follow what was there
    expect(buildFile.startsWith(GENERATED)).toBe(true);
    expect(buildFile).toContain('packaging.dex.useLegacyPackaging = true');
    expect(buildFile).toContain("androidResources.localeFilters.add('en')");
  });

  it('adds the rules only once when the project is generated again', () => {
    // Given a build file that already has them
    const buildFile = addLeanPackaging(GENERATED);

    // When it is processed again

    // Then nothing changes
    expect(addLeanPackaging(buildFile)).toBe(buildFile);
  });
});
