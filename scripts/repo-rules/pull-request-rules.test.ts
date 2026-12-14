import { describe, expect, it } from 'bun:test';

import { findPullRequestViolations } from './pull-request-rules';

type BodyParts = {
  readonly summary?: string;
  readonly before?: string;
  readonly after?: string;
  readonly door?: string;
  readonly blastRadius?: string;
};

function makeBody(parts: BodyParts = {}): string {
  return [
    '## Summary',
    '',
    parts.summary ??
      '```diff\n on(save)\n+  if content is unchanged\n+    return cached result\n```',
    '',
    '## Evidence',
    '',
    `- **Before:** ${parts.before ?? '`saves twice` fails'}`,
    `  **After:** ${parts.after ?? '`saves twice` passes'}`,
    '',
    '## Merge Danger',
    '',
    `**Door:** ${parts.door ?? 'two-way'}`,
    '',
    `**Blast Radius:** ${parts.blastRadius ?? 'saving'}`,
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
    // Given a body without the evidence section
    const body = makeBody().replace(/## Evidence[\s\S]*?(?=## Merge Danger)/, '');

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the section is named
    expect(violations).toEqual(['the "## Evidence" section is missing']);
  });

  it('reports a section left as the template comment', () => {
    // Given a summary holding only the template's placeholder
    const body = makeBody({ summary: '<!-- The smallest view that makes the change clear -->' });

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the empty section is named
    expect(violations).toEqual(['the "## Summary" section is empty']);
  });

  it('reports every problem in an untouched template at once', () => {
    // Given the template exactly as GitHub pre-fills it
    const body = makeBody({
      summary: '<!-- diagram -->',
      before: '<!-- failing run -->',
      after: '<!-- passing run -->',
      door: '<!-- one-way or two-way -->',
      blastRadius: '<!-- one word -->',
    });

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the summary and every field are named
    expect(violations).toEqual([
      'the "## Summary" section is empty',
      'fill in "**Before:**" under ## Evidence',
      'fill in "**After:**" under ## Evidence',
      '"**Door:**" under ## Merge Danger must be one-way or two-way',
      'fill in "**Blast Radius:**" under ## Merge Danger',
    ]);
  });

  it('reports evidence without a before and after', () => {
    // Given both evidence fields left as placeholders
    const body = makeBody({ before: '<!-- failing run -->', after: '<!-- passing run -->' });

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then both fields are named
    expect(violations).toEqual([
      'fill in "**Before:**" under ## Evidence',
      'fill in "**After:**" under ## Evidence',
    ]);
  });

  it('reports a door that is neither one-way nor two-way', () => {
    // Given a vague door
    const body = makeBody({ door: 'maybe' });

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the door is named
    expect(violations).toEqual(['"**Door:**" under ## Merge Danger must be one-way or two-way']);
  });

  it('reports a missing blast radius', () => {
    // Given a blank blast radius
    const body = makeBody({ blastRadius: '' });

    // When the pull request is checked
    const violations = findPullRequestViolations({ title: 'fix: x', body });

    // Then the blast radius is named
    expect(violations).toEqual(['fill in "**Blast Radius:**" under ## Merge Danger']);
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
