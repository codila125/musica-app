/**
 * Writes the Homebrew formula for the archives in a folder:
 * `bun scripts/desktop/write-formula.ts <version> <folder>`.
 */
import { join } from 'node:path';
import { archiveName, formula, type Platform } from './formula';

const [version, folder] = process.argv.slice(2);
if (version === undefined || folder === undefined) {
  throw new Error('Usage: bun scripts/desktop/write-formula.ts <version> <folder>');
}
const releaseVersion = version;
const releaseFolder = folder;

async function checksum(platform: Platform): Promise<string> {
  const archive = Bun.file(join(releaseFolder, archiveName(releaseVersion, platform)));
  return new Bun.CryptoHasher('sha256').update(await archive.arrayBuffer()).digest('hex');
}

const checksums = {
  'macos-arm64': await checksum('macos-arm64'),
  'macos-x86_64': await checksum('macos-x86_64'),
  'linux-x86_64': await checksum('linux-x86_64'),
  'linux-arm64': await checksum('linux-arm64'),
};
const path = join(releaseFolder, 'musica-desktop.rb');
await Bun.write(path, formula({ version: releaseVersion, checksums }));
console.log(`Wrote ${path}`);
