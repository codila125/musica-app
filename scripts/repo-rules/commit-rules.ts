import { findAiAttribution } from './ai-attribution';

const COMMIT_TYPES = [
  'feat',
  'fix',
  'refactor',
  'perf',
  'test',
  'docs',
  'chore',
  'ci',
  'build',
  'revert',
] as const;

const SUBJECT_PATTERN = new RegExp(`^(${COMMIT_TYPES.join('|')})(\\([a-z0-9-]+\\))?!?: \\S`);

/** Lists every way a commit message breaks the AGENTS.md Git rules. */
export function findCommitViolations(message: string): readonly string[] {
  const subject = message.split('\n', 1)[0] ?? '';
  const subjectViolations = SUBJECT_PATTERN.test(subject)
    ? []
    : [`subject must look like "type(scope): summary" with type one of ${COMMIT_TYPES.join(', ')}`];
  const attributionViolations = findAiAttribution(message).map(
    (attribution) => `must not carry ${attribution}`,
  );
  return [...subjectViolations, ...attributionViolations];
}
