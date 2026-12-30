import { describe, expect, it } from 'bun:test';
import { cask } from './cask';
import { archiveName } from './formula';
import { RELEASE } from './release.test-support';

describe('cask', () => {
  it('gives each kind of Mac the checksum of its own archive', () => {
    // Given a release for four kinds of computer
    const release = RELEASE;

    // When its cask is written
    const text = cask(release);

    // Then the checksums of the two Mac archives are in it, under Homebrew's names for the chips
    const checksums = [...text.matchAll(/(arm|intel): +"(\w{64})"/g)].map((pair) => [
      pair[1],
      pair[2],
    ]);
    expect(checksums).toEqual([
      ['arm', release.checksums['macos-arm64']],
      ['intel', release.checksums['macos-x86_64']],
    ]);
  });

  it('names its version where the app looks for updates', () => {
    // Given a newer release
    const release = { ...RELEASE, version: '1.20.3' };

    // When its cask is written
    const text = cask(release);

    // Then the version has a line of its own
    expect(text).toContain('\n  version "1.20.3"\n');
  });

  it('downloads the archives that the release attaches', () => {
    // Given the cask of a release
    const text = cask(RELEASE);

    // When Homebrew fills in the version and the chip
    const arm = /arch arm: "(\w+)"/.exec(text)?.[1] ?? '';
    const intel = /intel: "(\w+)"\n\n/.exec(text)?.[1] ?? '';
    const address = /url "(.+)"/.exec(text)?.[1]?.replaceAll('#{version}', RELEASE.version);

    // Then each chip gets the address of its archive
    const folder = 'https://github.com/codila125/musica-app/releases/download/desktop-v0.1.0';
    expect(address?.replace('#{arch}', arm)).toBe(
      `${folder}/${archiveName(RELEASE.version, 'macos-arm64')}`,
    );
    expect(address?.replace('#{arch}', intel)).toBe(
      `${folder}/${archiveName(RELEASE.version, 'macos-x86_64')}`,
    );
  });

  it('quits and removes the app by the name that macOS knows it by', () => {
    // Given the name in the property list of the app
    const id = 'np.com.psbaral.musica.desktop';

    // When the cask is written
    const text = cask(RELEASE);

    // Then uninstalling uses it for the app and for the files it leaves
    expect(text).toContain(`uninstall quit: "${id}"`);
    expect(text).toContain(`"~/Library/Application Support/${id}"`);
    expect(text).toContain(`"~/Library/Preferences/${id}.plist"`);
  });
});
