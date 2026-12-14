import { describe, expect, it } from 'bun:test';

import { findAiAttribution } from './ai-attribution';

describe('findAiAttribution', () => {
  it('accepts ordinary text that mentions no assistant', () => {
    // Given a normal change description
    const text = 'Adds a sleep timer.\n\nTested on a Pixel 8.';

    // When the text is checked
    const found = findAiAttribution(text);

    // Then nothing is reported
    expect(found).toEqual([]);
  });

  it('reports co-author and session trailers', () => {
    // Given trailers that credit an assistant
    const text =
      'fix: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_1';

    // When the text is checked
    const found = findAiAttribution(text);

    // Then every trailer is reported
    expect(found).toEqual([
      'an AI co-author trailer',
      'a Claude-Session trailer',
      'an assistant email or link',
    ]);
  });

  it('accepts co-author trailers for people and Dependabot', () => {
    // Given the trailers GitHub adds when squash-merging someone else's pull request
    const text =
      'fix(deps): bump x (#3)\n\nCo-authored-by: dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com>\nCo-authored-by: Jane Doe <jane@example.com>';

    // When the text is checked
    const found = findAiAttribution(text);

    // Then nothing is reported
    expect(found).toEqual([]);
  });

  it('reports a generated-with footer and its robot emoji', () => {
    // Given a tool's signature line
    const text = 'Summary.\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)';

    // When the text is checked
    const found = findAiAttribution(text);

    // Then the footer is reported
    expect(found).toEqual([
      'a "generated with" credit',
      'an assistant email or link',
      'the 🤖 attribution emoji',
    ]);
  });

  it('accepts a generated-with note that names no assistant', () => {
    // Given release-please's own footer
    const text =
      'This PR was generated with [Release Please](https://github.com/googleapis/release-please).';

    // When the text is checked
    const found = findAiAttribution(text);

    // Then nothing is reported
    expect(found).toEqual([]);
  });

  it('reports credit to other assistants in prose', () => {
    // Given a sentence that credits Copilot
    const text = 'This change was written with GitHub Copilot.';

    // When the text is checked
    const found = findAiAttribution(text);

    // Then the credit is reported
    expect(found).toEqual(['a credit to an AI assistant']);
  });
});
