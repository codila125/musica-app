import { describe, expect, it } from 'bun:test';

import { findFileViolations, MAX_FILE_LINES, type RepoFile } from './file-rules';

const RUST_FILE = 'desktop/src/queue.rs';

function makeRustFile(content: string, path: string = RUST_FILE): RepoFile {
  return { path, content };
}

function makeRustTest(name: string, body: string): string {
  return `    #[test]\n    fn ${name}() {\n${body}\n    }\n`;
}

const GWT_BODY =
  '        // Given a queue\n\n        // When it advances\n\n        // Then it moves';

describe('findFileViolations on Rust', () => {
  it('accepts Rust that follows every rule', () => {
    // Given a Rust file with an explained exception, an owned TODO and a complete test
    const content = [
      '#[expect(clippy::too_many_lines, reason = "one table reads best whole")]',
      '// TODO(codila125) shorten the table',
      makeRustTest('advances', GWT_BODY),
    ].join('\n');

    // When the file is checked
    const violations = findFileViolations([makeRustFile(content)]);

    // Then nothing is reported
    expect(violations).toEqual([]);
  });

  it('holds Rust files to the line cap but not the Cargo lockfile', () => {
    // Given a Rust file and a lockfile that are both over the cap
    const content = 'x\n'.repeat(MAX_FILE_LINES);
    const files = [makeRustFile(content), makeRustFile(content, 'desktop/Cargo.lock')];

    // When the files are checked
    const violations = findFileViolations(files);

    // Then only the source file is reported
    expect(violations).toEqual([{ path: RUST_FILE, message: 'has 501 lines (max 500)' }]);
  });

  it('reports a Rust test without a Given, When or Then comment', () => {
    // Given one complete test followed by one with no When comment
    const incomplete = '        // Given a queue\n\n        // Then it moves';
    const content = makeRustTest('first', GWT_BODY) + makeRustTest('second', incomplete);

    // When the file is checked
    const violations = findFileViolations([makeRustFile(content)]);

    // Then only the incomplete test is reported, by the line of its attribute
    expect(violations).toEqual([
      { path: `${RUST_FILE}:9`, message: 'test is missing a // When comment' },
    ]);
  });

  it('reports a TODO in Rust without an owner', () => {
    // Given an unowned TODO
    const files = [makeRustFile('// TODO make this faster')];

    // When the file is checked
    const violations = findFileViolations(files);

    // Then the TODO is reported on its line
    expect(violations).toEqual([
      { path: `${RUST_FILE}:1`, message: 'TODO needs an owner, e.g. TODO(name), or an issue link' },
    ]);
  });

  it('reports a whole Rust file that silences a lint', () => {
    // Given inner attributes that turn lints off for everything below them
    const files = [
      makeRustFile('#![allow(dead_code)]\n#![expect(clippy::unwrap_used, reason = "x")]'),
    ];

    // When the file is checked
    const violations = findFileViolations(files);

    // Then both are reported, because exceptions belong on the one item that needs them
    expect(violations).toEqual([
      { path: `${RUST_FILE}:1`, message: 'silences a lint for a whole file; put it on one item' },
      { path: `${RUST_FILE}:2`, message: 'silences a lint for a whole file; put it on one item' },
    ]);
  });

  it('reports an ignored Rust test', () => {
    // Given a test that never runs
    const files = [makeRustFile(`    #[ignore]\n${makeRustTest('skipped', GWT_BODY)}`)];

    // When the file is checked
    const violations = findFileViolations(files);

    // Then the attribute is reported
    expect(violations).toEqual([
      { path: `${RUST_FILE}:1`, message: 'skips a test; fix it or delete it' },
    ]);
  });
});
