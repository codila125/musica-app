import { $ } from 'bun';

import { findFileViolations, type RepoFile } from './file-rules';

const BINARY_FILE = /\.(png|jpg|jpeg|gif|webp|ico|ttf|otf|woff2?|icns)$/i;

const trackedPaths = (await $`git ls-files`.text()).split('\n').filter(Boolean);
const files: readonly RepoFile[] = await Promise.all(
  trackedPaths
    .filter((path) => !BINARY_FILE.test(path))
    .map(async (path) => ({ path, content: await Bun.file(path).text() })),
);

const violations = findFileViolations(files);
for (const { path, message } of violations) {
  console.error(`${path}: ${message}`);
}
console.log(`Checked ${files.length} files: ${violations.length} rule violations.`);
process.exit(violations.length > 0 ? 1 : 0);
