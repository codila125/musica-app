import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { $ } from 'bun';
import type { Library } from './licenses';

type Package = {
  readonly name: string;
  readonly version: string;
  readonly license: string | null;
  readonly manifest_path: string;
  /** Null for the crates of this repository. */
  readonly source: string | null;
};

const LICENSE_FILE = /^(licen[cs]e|copying|notice)/i;

async function licenseTexts(folder: string): Promise<readonly string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && LICENSE_FILE.test(entry.name));
  return Promise.all(files.map((file) => Bun.file(join(folder, file.name)).text()));
}

/** A crate from a Git repository often keeps its licence at the top of that repository. */
async function textsOf(library: Package): Promise<readonly string[]> {
  const folder = dirname(library.manifest_path);
  const own = await licenseTexts(folder);
  const isFromGit = library.source?.startsWith('git+') ?? false;
  return own.length > 0 || !isFromGit ? own : licenseTexts(join(folder, '../..'));
}

/** Reads the licences of everything that is built into the program for `target`. */
export async function collectLicenses(
  desktop: string,
  target: string,
): Promise<readonly Library[]> {
  const metadata: { readonly packages: readonly Package[] } =
    await $`cargo metadata --locked --format-version 1 --filter-platform ${target}`
      .cwd(desktop)
      .quiet()
      .json();
  const libraries = metadata.packages.filter((library) => library.source !== null);
  return Promise.all(
    libraries.map(async (library) => ({
      name: library.name,
      version: library.version,
      license: library.license ?? 'see its text',
      texts: await textsOf(library),
    })),
  );
}
