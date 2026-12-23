import { describe, expect, it } from 'bun:test';
import { type Library, licenseNotices } from './licenses';

function makeLibrary(name: string, texts: readonly string[]): Library {
  return { name, version: '1.0.0', license: 'MIT', texts };
}

describe('licenseNotices', () => {
  it('prints a text that libraries share only once', () => {
    // Given two libraries with the same licence text
    const libraries = [makeLibrary('one', ['Be kind.\n']), makeLibrary('two', ['Be kind.'])];

    // When their notices are written
    const notices = licenseNotices(libraries);

    // Then the text appears once, under both names
    expect(notices.split('Be kind.')).toHaveLength(2);
    expect(notices).toContain('one 1.0.0 (MIT)\ntwo 1.0.0 (MIT)\n=');
  });

  it('lists a library that ships no licence text', () => {
    // Given a library that only names its licence
    const libraries = [makeLibrary('bare', [])];

    // When the notices are written
    const notices = licenseNotices(libraries);

    // Then it is still named
    expect(notices).toContain('bare 1.0.0 (MIT)');
  });
});
