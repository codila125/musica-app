import { type CoverageSummary, findCoverageViolations, summarizeLcov } from './coverage-rules';

type CoverageTarget = { readonly report: string; readonly minimum: CoverageSummary };

// Ratchet: raise these as coverage grows, never lower them.
const TARGETS: Readonly<Record<string, CoverageTarget>> = {
  phone: { report: 'coverage/lcov.info', minimum: { lines: 0.968, functions: 0.944 } },
  desktop: { report: 'desktop/target/lcov.info', minimum: { lines: 0.85, functions: 0.84 } },
};

const name = process.argv[2] ?? 'phone';
const target = TARGETS[name];
if (target === undefined) {
  throw new Error(`Unknown coverage target "${name}"; use ${Object.keys(TARGETS).join(' or ')}`);
}

const summary = summarizeLcov(await Bun.file(target.report).text());
const violations = findCoverageViolations(summary, target.minimum);
for (const violation of violations) {
  console.error(violation);
}
console.log(
  `Coverage: ${(summary.lines * 100).toFixed(2)}% lines, ${(summary.functions * 100).toFixed(2)}% functions.`,
);
process.exit(violations.length > 0 ? 1 : 0);
