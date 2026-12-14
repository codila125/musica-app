import { findAiAttribution } from './ai-attribution';

// Mirrors .github/pull_request_template.md.
const REQUIRED_SECTIONS = ['What and why', 'How it was tested', 'Checklist'] as const;
const TEMPLATE_COMMENT = /<!--[\s\S]*?-->/;
const UNTICKED_ITEM = /^\s*- \[ \] (.+)$/gm;

type PullRequest = {
  readonly title: string;
  readonly body: string;
  /** Dependabot and release-please write their own descriptions. */
  readonly isBot?: boolean;
};

function sectionContent(body: string, heading: string): string | undefined {
  const sections = body.split(/^## /m);
  const section = sections.find((part) => part.startsWith(`${heading}\n`));
  // Only checks for text outside the placeholders; nothing here is rendered as HTML.
  return section?.slice(heading.length).split(TEMPLATE_COMMENT).join('').trim();
}

function findTemplateViolations(body: string): readonly string[] {
  const sectionViolations = REQUIRED_SECTIONS.flatMap((heading) => {
    const content = sectionContent(body, heading);
    if (content === undefined) return [`the "## ${heading}" section is missing`];
    return content === '' ? [`the "## ${heading}" section is empty`] : [];
  });
  const checklist = sectionContent(body, 'Checklist') ?? '';
  const untickedViolations = [...checklist.matchAll(UNTICKED_ITEM)].map(
    ([, item]) => `tick the checklist item "${item}"`,
  );
  return [...sectionViolations, ...untickedViolations];
}

/** Lists every way a pull request breaks the description template or credits an AI tool. */
export function findPullRequestViolations(pullRequest: PullRequest): readonly string[] {
  const templateViolations = pullRequest.isBot ? [] : findTemplateViolations(pullRequest.body);
  const attributionViolations = findAiAttribution(`${pullRequest.title}\n${pullRequest.body}`).map(
    (attribution) => `remove ${attribution}`,
  );
  return [...templateViolations, ...attributionViolations];
}
