import { findPullRequestViolations } from './pull-request-rules';

// GitHub Actions passes the pull request through the environment, never through the shell.
const { PR_TITLE: title = '', PR_BODY: body = '', PR_AUTHOR_TYPE: authorType = '' } = process.env;

const violations = findPullRequestViolations({ title, body, isBot: authorType === 'Bot' });
for (const violation of violations) {
  console.error(`pull request: ${violation}`);
}
console.log(`Checked the pull request description: ${violations.length} violations.`);
process.exit(violations.length === 0 ? 0 : 1);
