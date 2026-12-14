import { appendFile } from 'node:fs/promises';
import { $ } from 'bun';

import { affectsApp } from './app-changes';

const [base, head] = Bun.argv.slice(2);
if (!base || !head) {
  console.error('Usage: bun scripts/deploy/check-app-changes.ts <base> <head>');
  process.exit(2);
}

// A new branch pushes with an all-zero base, so everything counts as changed.
const isNewBranch = /^0+$/.test(base);
const changedPaths = isNewBranch
  ? []
  : (await $`git diff --name-only ${base} ${head}`.text()).split('\n').filter(Boolean);
const shouldDeploy = isNewBranch || affectsApp(changedPaths);

console.log(
  shouldDeploy
    ? 'The app changed: deploying.'
    : `Only non-app files changed, skipping the deploy:\n${changedPaths.join('\n')}`,
);
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT, `affects-app=${shouldDeploy}\n`);
}
