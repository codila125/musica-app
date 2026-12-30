/**
 * Writes the Homebrew formula and cask for the archives in a folder:
 * `bun scripts/desktop/write-homebrew.ts <version> <folder>`.
 */
import { join } from 'node:path';
import { cask } from './cask';
import { archiveName, formula, type Platform, type Release } from './formula';

const [version, folder] = process.argv.slice(2);
if (version === undefined || folder === undefined) {
  throw new Error('Usage: bun scripts/desktop/write-homebrew.ts <version> <folder>');
}
const releaseVersion = version;
const releaseFolder = folder;

async function checksum(platform: Platform): Promise<string> {
  const archive = Bun.file(join(releaseFolder, archiveName(releaseVersion, platform)));
  return new Bun.CryptoHasher('sha256').update(await archive.arrayBuffer()).digest('hex');
}

const release: Release = {
  version: releaseVersion,
  checksums: {
    'macos-arm64': await checksum('macos-arm64'),
    'macos-x86_64': await checksum('macos-x86_64'),
    'linux-x86_64': await checksum('linux-x86_64'),
    'linux-arm64': await checksum('linux-arm64'),
  },
};

const files = { 'musica-desktop.rb': formula(release), 'musica-app.rb': cask(release) };
for (const [name, text] of Object.entries(files)) {
  const path = join(releaseFolder, name);
  await Bun.write(path, text);
  console.log(`Wrote ${path}`);
}
