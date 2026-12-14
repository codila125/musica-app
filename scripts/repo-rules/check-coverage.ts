import { type CoverageSummary, findCoverageViolations, summarizeLcov } from './coverage-rules';

// Ratchet: raise these as coverage grows, never lower them.
const MINIMUM_COVERAGE: CoverageSummary = { lines: 0.968, functions: 0.944 };
const LCOV_PATH = 'coverage/lcov.info';

const summary = summarizeLcov(await Bun.file(LCOV_PATH).text());
const violations = findCoverageViolations(summary, MINIMUM_COVERAGE);
for (const violation of violations) {
  console.error(violation);
}
console.log(
  `Coverage: ${(summary.lines * 100).toFixed(2)}% lines, ${(summary.functions * 100).toFixed(2)}% functions.`,
);
process.exit(violations.length > 0 ? 1 : 0);
