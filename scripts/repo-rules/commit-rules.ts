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
const FORBIDDEN_TRAILERS = ['Co-Authored-By', 'Claude-Session'] as const;

/** Lists every way a commit message breaks the AGENTS.md Git rules. */
export function findCommitViolations(message: string): readonly string[] {
  const subject = message.split('\n', 1)[0] ?? '';
  const subjectViolations = SUBJECT_PATTERN.test(subject)
    ? []
    : [`subject must look like "type(scope): summary" with type one of ${COMMIT_TYPES.join(', ')}`];
  const trailerViolations = FORBIDDEN_TRAILERS.filter((trailer) =>
    new RegExp(`^${trailer}:`, 'im').test(message),
  ).map((trailer) => `must not carry a ${trailer} trailer`);
  return [...subjectViolations, ...trailerViolations];
}
