import { describe, expect, it } from 'bun:test';
import { archiveName, formula } from './formula';

const RELEASE = {
  version: '0.1.0',
  checksums: {
    'macos-arm64': 'a'.repeat(64),
    'macos-x86_64': 'b'.repeat(64),
    'linux-x86_64': 'c'.repeat(64),
    'linux-arm64': 'd'.repeat(64),
  },
};

describe('formula', () => {
  it('pairs every archive with its own checksum', () => {
    // Given a release for four kinds of computer
    const release = RELEASE;

    // When its formula is written
    const text = formula(release);

    // Then each address is followed by the checksum of that archive
    const pairs = [...text.matchAll(/([\w-]+)\.tar\.gz"\n\s+sha256 "(\w)/g)].map((pair) => [
      pair[1],
      pair[2],
    ]);
    expect(pairs).toEqual([
      ['0-macos-arm64', 'a'],
      ['0-macos-x86_64', 'b'],
      ['0-linux-arm64', 'd'],
      ['0-linux-x86_64', 'c'],
    ]);
  });

  it('starts the Linux program with the libraries and the address that Homebrew keeps', () => {
    // Given a program that looks only where the system keeps its libraries
    const release = RELEASE;

    // When the formula is written
    const text = formula(release);

    // Then its command names Homebrew's folders, none of them with a version in it
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this is Ruby around a shell script
    expect(text).toContain('"${LD_LIBRARY_PATH:+$LD_LIBRARY_PATH:}#{libraries}"');
    expect(text).toContain('export APPIMAGE="#{opt_bin}/musica-desktop"');
    expect(text).toContain('exec "#{opt_libexec}/musica-desktop" "$@"');
  });

  it('does not take the name of the terminal player in the same tap', () => {
    // Given the tap already has a formula called musica
    const taken = 'class Musica <';

    // When the formula is written
    const text = formula(RELEASE);

    // Then it has another name
    expect(text).not.toContain(taken);
    expect(text).toStartWith('class MusicaDesktop < Formula');
  });
});

describe('archiveName', () => {
  it('names the version and the computer', () => {
    // Given a version and a computer
    const version = '0.1.0';

    // When its archive is named
    const name = archiveName(version, 'linux-arm64');

    // Then both are in it
    expect(name).toBe('musica-desktop-0.1.0-linux-arm64.tar.gz');
  });
});
