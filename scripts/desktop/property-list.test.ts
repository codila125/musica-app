import { describe, expect, it } from 'bun:test';
import { appPropertyList, widgetPropertyList } from './property-list';

describe('appPropertyList', () => {
  it('asks macOS not to hold on to freed memory', () => {
    // Given any version of the app
    const version = '1.2.3';

    // When macOS is told about it
    const list = appPropertyList(version);

    // Then its memory is given back while it runs
    expect(list).toContain('<key>MallocSpaceEfficient</key><string>1</string>');
  });

  it('names the version and allows Live Activities', () => {
    // Given a version
    const version = '1.2.3';

    // When the app is described
    const list = appPropertyList(version);

    // Then macOS finds both
    expect(list).toContain('<key>CFBundleShortVersionString</key><string>1.2.3</string>');
    expect(list).toContain('<key>NSSupportsLiveActivities</key><true/>');
  });

  it('escapes what XML would read as markup', () => {
    // Given a version with markup in it
    const version = '<1&2>';

    // When the app is described
    const list = appPropertyList(version);

    // Then it is plain text
    expect(list).toContain('<string>&lt;1&amp;2&gt;</string>');
  });
});

describe('widgetPropertyList', () => {
  it('belongs to the app, as macOS only loads extensions that do', () => {
    // Given the id of the app
    const parent = 'np.com.psbaral.musica.desktop';

    // When the extension is described
    const list = widgetPropertyList('1.0.0');

    // Then its id starts with it
    expect(list).toContain(`<string>${parent}.widgets</string>`);
  });
});
