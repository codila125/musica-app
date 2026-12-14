import { existsSync } from 'node:fs';
import { $ } from 'bun';

import { findCommitViolations } from './commit-rules';

const USAGE =
  'Usage: bun scripts/repo-rules/check-commits.ts <base>..<head> | --message-file <path>';
// Squashed away by `git rebase --autosquash` before anything is pushed.
const AUTOSQUASH_PREFIX = /^(fixup|squash|amend)! /;

type CheckedCommit = { readonly label: string; readonly message: string };

async function commitsInRange(range: string): Promise<readonly CheckedCommit[]> {
  // Merge commits carry git's own message, so only authored commits are checked.
  const hashes = (await $`git rev-list --no-merges ${range}`.text()).split('\n').filter(Boolean);
  return Promise.all(
    hashes.map(async (hash) => ({
      label: hash.slice(0, 7),
      message: await $`git log -1 --format=%B ${hash}`.text(),
    })),
  );
}

async function commitBeingWritten(path: string): Promise<readonly CheckedCommit[]> {
  const gitDirectory = (await $`git rev-parse --git-dir`.text()).trim();
  const message = (await Bun.file(path).text())
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n')
    .trim();
  const isMerge = existsSync(`${gitDirectory}/MERGE_HEAD`);
  return isMerge || AUTOSQUASH_PREFIX.test(message) ? [] : [{ label: 'new commit', message }];
}

const [mode, path] = Bun.argv.slice(2);
if (!mode || (mode === '--message-file' && !path)) {
  console.error(USAGE);
  process.exit(2);
}

const commits =
  mode === '--message-file' && path ? await commitBeingWritten(path) : await commitsInRange(mode);
let violationCount = 0;
for (const { label, message } of commits) {
  for (const violation of findCommitViolations(message)) {
    violationCount += 1;
    console.error(`${label} "${message.split('\n', 1)[0]}": ${violation}`);
  }
}
console.log(`Checked ${commits.length} commits: ${violationCount} rule violations.`);
process.exit(violationCount > 0 ? 1 : 0);
