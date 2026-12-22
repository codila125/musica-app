import { describe, expect, it } from 'bun:test';

import { findFileViolations, MAX_FILE_LINES, type RepoFile } from './file-rules';

function makeFile(path: string, content = ''): RepoFile {
  return { path, content };
}

function makeLines(count: number): string {
  return Array.from({ length: count }, (_, index) => `line ${index}`).join('\n');
}

function makeTestBlock(body: string): string {
  return `describe('thing', () => {\n  it('does something', () => {\n${body}\n  });\n});\n`;
}

const GWT_BODY = '    // Given a thing\n\n    // When it runs\n\n    // Then it works';

describe('findFileViolations', () => {
  it('accepts a repository that follows every rule', () => {
    // Given files that follow the repository rules
    const files = [
      makeFile('src/a.ts', makeLines(MAX_FILE_LINES)),
      makeFile('src/a.test.ts', makeTestBlock(GWT_BODY)),
      makeFile('package.json', JSON.stringify({ scripts: { test: 'bun test' } })),
    ];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then nothing is reported
    expect(violations).toEqual([]);
  });

  it('reports a file over the line cap', () => {
    // Given a source file one line over the cap
    const files = [makeFile('src/big.ts', makeLines(MAX_FILE_LINES + 1))];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the file is reported with its line count
    expect(violations).toEqual([{ path: 'src/big.ts', message: 'has 501 lines (max 500)' }]);
  });

  it('exempts the Bun lockfile from the line cap', () => {
    // Given a lockfile longer than the cap
    const files = [makeFile('bun.lock', makeLines(MAX_FILE_LINES + 1))];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the lockfile is not reported
    expect(violations).toEqual([]);
  });

  it('reports JavaScript source files', () => {
    // Given JavaScript files in the repository
    const files = [makeFile('scripts/tool.js'), makeFile('src/view.jsx'), makeFile('a.mjs')];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then each one is reported as needing TypeScript
    expect(violations.map((violation) => violation.path)).toEqual([
      'scripts/tool.js',
      'src/view.jsx',
      'a.mjs',
    ]);
  });

  it('reports lockfiles from other package managers', () => {
    // Given npm, yarn and pnpm lockfiles
    const files = [
      makeFile('package-lock.json'),
      makeFile('yarn.lock'),
      makeFile('pnpm-lock.yaml'),
    ];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then each is reported, because only bun.lock is allowed
    expect(violations).toHaveLength(3);
  });

  it('reports package scripts and workflows that call another package manager', () => {
    // Given a package script using npx and a workflow step using npm
    const files = [
      makeFile('package.json', JSON.stringify({ scripts: { lint: 'npx biome lint' } })),
      makeFile('.github/workflows/ci.yml', 'steps:\n  - run: npm install\n'),
    ];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then both are reported with the offending command
    expect(violations).toEqual([
      { path: 'package.json', message: 'script "lint" uses npx; use bun or bunx' },
      { path: '.github/workflows/ci.yml:2', message: 'uses npm; use bun or bunx' },
    ]);
  });

  it('reports a TypeScript suppression without an issue link', () => {
    // Given a ts-expect-error with only a reason
    const files = [makeFile('src/a.ts', '// @ts-expect-error the types are wrong\nconst a = 1;')];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the suppression is reported on its line
    expect(violations).toEqual([
      { path: 'src/a.ts:1', message: 'TypeScript suppression needs a reason and an issue link' },
    ]);
  });

  it('accepts a TypeScript suppression with a reason and an issue link', () => {
    // Given a ts-expect-error explaining why and linking the issue
    const content =
      '// @ts-expect-error upstream types miss `x` https://github.com/o/r/issues/1\nconst a = 1;';
    const files = [makeFile('src/a.ts', content)];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then it is allowed
    expect(violations).toEqual([]);
  });

  it('reports a TODO without an owner or issue link', () => {
    // Given an unowned TODO comment
    const files = [makeFile('src/a.ts', 'const a = 1;\n// TODO make this faster')];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the TODO is reported on its line
    expect(violations).toEqual([
      { path: 'src/a.ts:2', message: 'TODO needs an owner, e.g. TODO(name), or an issue link' },
    ]);
  });

  it('accepts a TODO with an owner', () => {
    // Given a TODO naming its owner
    const files = [makeFile('src/a.ts', '// TODO(codila125) make this faster')];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then it is allowed
    expect(violations).toEqual([]);
  });

  it('reports tests importing Jest or Vitest', () => {
    // Given a test importing from vitest
    const content = `import { it } from 'vitest';\n${makeTestBlock(GWT_BODY)}`;
    const files = [makeFile('src/a.test.ts', content)];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the import is reported, because tests use bun:test
    expect(violations).toEqual([
      { path: 'src/a.test.ts:1', message: 'imports vitest; tests use bun:test' },
    ]);
  });

  it('reports a test missing a Given, When or Then comment', () => {
    // Given a test with no When comment
    const body = '    // Given a thing\n\n    // Then it works';
    const files = [makeFile('src/a.test.tsx', makeTestBlock(body))];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the test is reported by its starting line
    expect(violations).toEqual([
      { path: 'src/a.test.tsx:2', message: 'test is missing a // When comment' },
    ]);
  });

  it('reports Given-When-Then comments that are out of order', () => {
    // Given a test whose When comment comes before its Given comment
    const body = '    // When it runs\n\n    // Given a thing\n\n    // Then it works';
    const files = [makeFile('src/a.test.ts', makeTestBlock(body))];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the out-of-order phases are reported
    expect(violations).toEqual([
      { path: 'src/a.test.ts:2', message: 'test comments must be ordered Given, When, Then' },
    ]);
  });

  it('checks the Given-When-Then comments of every test in a file', () => {
    // Given a file whose second test lacks a Then comment
    const content = [
      "it('first', () => {",
      '  // Given a\n  // When b\n  // Then c',
      '});',
      "it.each([1, 2])('second %p', () => {",
      '  // Given a\n  // When b',
      '});',
    ].join('\n');
    const files = [makeFile('test/a.test.ts', content)];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then only the second test is reported
    expect(violations).toEqual([
      { path: 'test/a.test.ts:6', message: 'test is missing a // Then comment' },
    ]);
  });

  it('does not flag the rule definitions for naming the patterns they ban', () => {
    // Given the rule sources, which must spell out banned imports and comments
    const content = "// TODO make this faster\nimport { it } from 'vitest';";
    const files = [makeFile('scripts/repo-rules/file-rules.test.ts', content)];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the rule sources are not reported
    expect(violations).toEqual([]);
  });

  it('reports a tsconfig that turns strict mode off', () => {
    // Given a tsconfig without strict mode
    const files = [makeFile('tsconfig.json', JSON.stringify({ compilerOptions: {} }))];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then the missing strict flag is reported
    expect(violations).toEqual([
      { path: 'tsconfig.json', message: 'compilerOptions.strict must be true' },
    ]);
  });
});
