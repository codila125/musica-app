import { describe, expect, it } from 'bun:test';

import { findPullRequestViolations } from './pull-request-rules';

function makeBody(overrides: { readonly whatAndWhy?: string; readonly checklist?: string } = {}) {
  return [
    '## What and why',
    '',
    overrides.whatAndWhy ?? 'Adds a sleep timer so playback stops at night. Closes #12',
    '',
    '## How it was tested',
    '',
    'Unit tests for the timer; checked on a Pixel 8.',
    '',
    '## Checklist',
    '',
    overrides.checklist ?? '- [x] Test written first\n- [X] `bun run verify` passes',
  ].join('\n');
}

describe('findPullRequestViolations', () => {
  it('accepts a description that follows the template', () => {
    // Given a filled-in template
    const pullRequest = { title: 'feat(player): add a sleep timer', body: makeBody() };

    // When the pull request is checked
    const violations = findPullRequestViolations(pullRequest);

    // Then nothing is reported
    expect(violations).toEqual([]);
  });

  it('reports a missing section', () => {
    // Given a body without the testing section
    const body = makeBody().replace(/## How it was tested[\s\S]*?(?=## Checklist)/, '');

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the section is named
    expect(violations).toEqual(['the "## How it was tested" section is missing']);
  });

  it('reports a section left as the template comment', () => {
    // Given a section holding only the template's placeholder
    const body = makeBody({ whatAndWhy: '<!-- What does this change do? -->' });

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the empty section is named
    expect(violations).toEqual(['the "## What and why" section is empty']);
  });

  it('reports an unticked checklist item', () => {
    // Given a checklist with one box left open
    const body = makeBody({ checklist: '- [x] Test written first\n- [ ] `bun run verify` passes' });

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the open item is named
    expect(violations).toEqual(['tick the checklist item "`bun run verify` passes"']);
  });

  it('reports AI attribution in the title or body', () => {
    // Given a body ending in a tool's footer
    const body = `${makeBody()}\n\n🤖 Generated with Claude Code`;

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then each attribution is reported
    expect(violations).toEqual([
      'remove a "generated with" credit',
      'remove the 🤖 attribution emoji',
    ]);
  });

  it('checks only attribution for pull requests opened by bots', () => {
    // Given a Dependabot body that has no template sections
    const pullRequest = { title: 'fix(deps): bump x', body: 'Bumps x.', isBot: true };

    // When the pull request is checked
    const violations = findPullRequestViolations(pullRequest);

    // Then the missing template is not reported
    expect(violations).toEqual([]);
  });
});
