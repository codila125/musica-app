import { describe, expect, it } from 'bun:test';

import { findCommitViolations } from './commit-rules';

describe('findCommitViolations', () => {
  it('accepts a Conventional Commit with a scope', () => {
    // Given a scoped feature commit
    const message = 'feat(player): add a sleep timer\n\nPauses playback after a set time.';

    // When the message is checked
    const violations = findCommitViolations(message);

    // Then nothing is reported
    expect(violations).toEqual([]);
  });

  it('accepts a breaking-change commit without a scope', () => {
    // Given a breaking refactor
    const message = 'refactor!: drop the legacy queue format';

    // When the message is checked
    const violations = findCommitViolations(message);

    // Then nothing is reported
    expect(violations).toEqual([]);
  });

  it('reports a subject that is not a Conventional Commit', () => {
    // Given a free-form subject
    const message = 'Fixed the player';

    // When the message is checked
    const violations = findCommitViolations(message);

    // Then the subject is reported
    expect(violations).toEqual([
      'subject must look like "type(scope): summary" with type one of feat, fix, refactor, perf, test, docs, chore, ci, build, revert',
    ]);
  });

  it('reports an unknown commit type', () => {
    // Given a commit using a type outside the allowed list
    const message = 'wip: half done';

    // When the message is checked
    const violations = findCommitViolations(message);

    // Then the subject is reported
    expect(violations).toHaveLength(1);
  });

  it('reports an AI co-author trailer', () => {
    // Given a commit crediting Copilot as a co-author
    const message = 'fix: stop the crash\n\nCo-Authored-By: Copilot <copilot@github.com>';

    // When the message is checked
    const violations = findCommitViolations(message);

    // Then the trailer is reported
    expect(violations).toEqual(['must not carry an AI co-author trailer']);
  });

  it('reports a Claude-Session trailer', () => {
    // Given a commit carrying a session link trailer
    const message = 'fix: stop the crash\n\nClaude-Session: https://claude.ai/code/session_1';

    // When the message is checked
    const violations = findCommitViolations(message);

    // Then the trailer is reported
    expect(violations).toEqual([
      'must not carry a Claude-Session trailer',
      'must not carry an assistant email or link',
    ]);
  });

  it('reports a generated-with footer', () => {
    // Given a commit signed off by a coding assistant
    const message = 'fix: stop the crash\n\nGenerated with Claude Code';

    // When the message is checked
    const violations = findCommitViolations(message);

    // Then the footer is reported
    expect(violations).toEqual(['must not carry a "generated with" credit']);
  });
});
