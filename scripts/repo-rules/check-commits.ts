import { $ } from 'bun';

import { findCommitViolations } from './commit-rules';

const range = Bun.argv[2];
if (!range) {
  console.error('Usage: bun scripts/repo-rules/check-commits.ts <base>..<head>');
  process.exit(2);
}

// Merge commits carry git's own message, so only authored commits are checked.
const hashes = (await $`git rev-list --no-merges ${range}`.text()).split('\n').filter(Boolean);
let violationCount = 0;
for (const hash of hashes) {
  const message = await $`git log -1 --format=%B ${hash}`.text();
  for (const violation of findCommitViolations(message)) {
    violationCount += 1;
    console.error(`${hash.slice(0, 7)} ${message.split('\n', 1)[0]}: ${violation}`);
  }
}
console.log(`Checked ${hashes.length} commits: ${violationCount} rule violations.`);
process.exit(violationCount > 0 ? 1 : 0);
