export const MAX_FILE_LINES = 500;

export type RepoFile = {
  readonly path: string;
  readonly content: string;
};

export type Violation = {
  readonly path: string;
  readonly message: string;
};

const LINE_CAP_EXEMPT = new Set(['bun.lock', 'desktop/Cargo.lock']);
// The rule sources have to spell out the comments and imports they ban.
const RULE_SOURCES = 'scripts/repo-rules/';
const JAVASCRIPT_SOURCE = /\.(js|jsx|mjs|cjs)$/;
const FOREIGN_LOCKFILES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml',
]);
const FOREIGN_PACKAGE_MANAGER = /(?:^|[\s;&|(])(npx|npm|yarn|pnpm)(?=\s|$)/;
const CODE_FILE = /\.(ts|tsx)$/;
const TEST_FILE = /\.test\.(ts|tsx)$/;
const RUST_FILE = /\.rs$/;
const TYPESCRIPT_SUPPRESSION = /@ts-(ignore|expect-error|nocheck)/;
const ISSUE_LINK = /https:\/\/\S+/;
const UNOWNED_TODO = /\b(TODO|FIXME)\b(?!\([^)]+\))/;
const FOREIGN_TEST_FRAMEWORK = /from '(vitest|jest|@jest\/[^']+)'/;
const TEST_START = /^\s*it(?:\.each\(.*\))?\(/;
const RUST_TEST_START = /^\s*#\[test\]/;
const RUST_FILE_WIDE_EXCEPTION = /^\s*#!\[(allow|expect|warn)\(/;
const RUST_IGNORED_TEST = /^\s*#\[ignore\b/;
const GWT_PHASES = ['Given', 'When', 'Then'] as const;

function lineViolations(
  file: RepoFile,
  pattern: RegExp,
  describe: (match: RegExpMatchArray, line: string) => string | undefined,
): readonly Violation[] {
  return file.content.split('\n').flatMap((line, index) => {
    const match = line.match(pattern);
    const message = match ? describe(match, line) : undefined;
    return message ? [{ path: `${file.path}:${index + 1}`, message }] : [];
  });
}

function checkLineCap(file: RepoFile): readonly Violation[] {
  if (LINE_CAP_EXEMPT.has(file.path)) {
    return [];
  }
  const lineCount = file.content.split('\n').length;
  return lineCount > MAX_FILE_LINES
    ? [{ path: file.path, message: `has ${lineCount} lines (max ${MAX_FILE_LINES})` }]
    : [];
}

function checkLanguageAndLockfiles(file: RepoFile): readonly Violation[] {
  if (JAVASCRIPT_SOURCE.test(file.path)) {
    return [{ path: file.path, message: 'is JavaScript; write it in TypeScript' }];
  }
  const fileName = file.path.split('/').pop() ?? '';
  return FOREIGN_LOCKFILES.has(fileName)
    ? [{ path: file.path, message: 'is a foreign lockfile; only bun.lock is allowed' }]
    : [];
}

function checkPackageScripts(file: RepoFile): readonly Violation[] {
  if (file.path !== 'package.json') {
    return [];
  }
  const { scripts = {} } = JSON.parse(file.content) as { scripts?: Record<string, string> };
  return Object.entries(scripts).flatMap(([name, command]) => {
    const manager = command.match(FOREIGN_PACKAGE_MANAGER)?.[1];
    return manager
      ? [{ path: file.path, message: `script "${name}" uses ${manager}; use bun or bunx` }]
      : [];
  });
}

function checkWorkflowCommands(file: RepoFile): readonly Violation[] {
  if (!file.path.startsWith('.github/workflows/')) {
    return [];
  }
  return lineViolations(file, FOREIGN_PACKAGE_MANAGER, (match, line) =>
    line.trimStart().startsWith('#') ? undefined : `uses ${match[1]}; use bun or bunx`,
  );
}

function isCheckedCode(file: RepoFile): boolean {
  return CODE_FILE.test(file.path) && !file.path.startsWith(RULE_SOURCES);
}

function checkTodoOwners(file: RepoFile): readonly Violation[] {
  return lineViolations(file, UNOWNED_TODO, (_match, line) =>
    ISSUE_LINK.test(line) ? undefined : 'TODO needs an owner, e.g. TODO(name), or an issue link',
  );
}

function checkCodeComments(file: RepoFile): readonly Violation[] {
  if (!isCheckedCode(file)) {
    return [];
  }
  return [
    ...lineViolations(file, TYPESCRIPT_SUPPRESSION, (_match, line) =>
      ISSUE_LINK.test(line) ? undefined : 'TypeScript suppression needs a reason and an issue link',
    ),
    ...checkTodoOwners(file),
  ];
}

function checkRust(file: RepoFile): readonly Violation[] {
  if (!RUST_FILE.test(file.path)) {
    return [];
  }
  return [
    ...checkTodoOwners(file),
    ...lineViolations(
      file,
      RUST_FILE_WIDE_EXCEPTION,
      () => 'silences a lint for a whole file; put it on one item',
    ),
    ...lineViolations(file, RUST_IGNORED_TEST, () => 'skips a test; fix it or delete it'),
  ];
}

function phaseViolation(testBody: readonly string[]): string | undefined {
  let previous = -1;
  for (const phase of GWT_PHASES) {
    const pattern = new RegExp(`^\\s*// ${phase}(?:\\s|$)`);
    const position = testBody.findIndex((line) => pattern.test(line));
    if (position === -1) return `test is missing a // ${phase} comment`;
    if (position < previous) return 'test comments must be ordered Given, When, Then';
    previous = position;
  }
  return undefined;
}

function testStartPattern(path: string): RegExp | undefined {
  if (RUST_FILE.test(path)) return RUST_TEST_START;
  return TEST_FILE.test(path) ? TEST_START : undefined;
}

function checkGivenWhenThen(file: RepoFile): readonly Violation[] {
  const testStart = testStartPattern(file.path);
  if (testStart === undefined) {
    return [];
  }
  const lines = file.content.split('\n');
  const testStarts = lines.flatMap((line, index) => (testStart.test(line) ? [index] : []));
  return testStarts.flatMap((start, position) => {
    const violation = phaseViolation(lines.slice(start, testStarts[position + 1] ?? lines.length));
    return violation ? [{ path: `${file.path}:${start + 1}`, message: violation }] : [];
  });
}

function checkTestFramework(file: RepoFile): readonly Violation[] {
  if (!isCheckedCode(file)) {
    return [];
  }
  return lineViolations(
    file,
    FOREIGN_TEST_FRAMEWORK,
    (match) => `imports ${match[1]}; tests use bun:test`,
  );
}

function checkStrictTypeScript(file: RepoFile): readonly Violation[] {
  if (file.path !== 'tsconfig.json') {
    return [];
  }
  const { compilerOptions } = JSON.parse(file.content) as {
    compilerOptions?: { strict?: boolean };
  };
  return compilerOptions?.strict === true
    ? []
    : [{ path: file.path, message: 'compilerOptions.strict must be true' }];
}

const RULES = [
  checkLineCap,
  checkLanguageAndLockfiles,
  checkPackageScripts,
  checkWorkflowCommands,
  checkCodeComments,
  checkRust,
  checkTestFramework,
  checkGivenWhenThen,
  checkStrictTypeScript,
] as const;

/** Lists every AGENTS.md rule broken by the given files that TypeScript and Biome cannot check. */
export function findFileViolations(files: readonly RepoFile[]): readonly Violation[] {
  return files.flatMap((file) => RULES.flatMap((rule) => rule(file)));
}
